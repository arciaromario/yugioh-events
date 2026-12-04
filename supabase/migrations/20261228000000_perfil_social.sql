-- Perfil y social (RF-93 a RF-98 de docs/extension-jugador.html).
--
-- · player_record(): victorias y derrotas en total, en torneos y en duelos, racha actual
--   y mejor racha (RF-93).
-- · El deck usado en cada partida (RF-95): registrations.deck_id en los torneos y
--   match_decks en los duelos; deck_records y recipe_record() dan su récord.
-- · Insignias (RF-96): catálogo achievements, ganadas en player_achievements y
--   award_achievements(), que llaman los triggers. Catálogo en docs/insignias.html.
-- · Seguir a jugadores y su actividad (RF-97): follows y activity_feed().
-- · Bloquear (RF-98): blocks, privada; quien está bloqueado no puede retarte, aceptar tu
--   reto abierto, recibir su aviso ni seguirte.

-- ───────────────────────── Estadísticas (RF-93) ─────────────────────────
-- Resultados confirmados de un jugador, en orden. Sin byes. Las lee player_record() y
-- award_achievements(); respetan la RLS de matches de quien llama.
create or replace function public.player_results(p_player uuid)
returns table (match_id uuid, at timestamptz, is_duel boolean, rival_id uuid, mine smallint, theirs smallint)
language sql stable set search_path = public as $$
  select m.id, coalesce(m.confirmed_at, m.created_at), m.challenge_id is not null,
         case when m.player1_id = p_player then m.player2_id else m.player1_id end,
         case when m.player1_id = p_player then m.player1_games else m.player2_games end,
         case when m.player1_id = p_player then m.player2_games else m.player1_games end
  from matches m
  where m.status = 'confirmed' and m.player2_id is not null
    and p_player in (m.player1_id, m.player2_id)
  order by 2, m.id
$$;

-- La racha más larga de victorias: grupos de resultados iguales seguidos.
create or replace function public.best_win_streak(p_player uuid)
returns integer
language sql stable set search_path = public as $$
  select coalesce(max(n), 0)::integer from (
    select count(*) as n from (
      select mine > theirs as won,
             row_number() over (order by at, match_id)
               - row_number() over (partition by mine > theirs, mine = theirs order by at, match_id) as grp,
             mine = theirs as draw
      from public.player_results(p_player)
    ) x where won group by grp
  ) g
$$;

-- {all, tournament, duel: {wins, losses, draws}, streak: {kind: win|loss|null, n}, best_streak}
create or replace function public.player_record(p_player uuid)
returns jsonb
language sql stable set search_path = public as $$
  with r as (
    select *, case when mine > theirs then 'win' when mine < theirs then 'loss' else 'draw' end as res,
           row_number() over (order by at desc, match_id desc) as back
    from public.player_results(p_player)
  ),
  last_res as (select res from r where back = 1),
  -- Racha actual: resultados iguales al último, desde el final hasta el primero distinto.
  cut as (select coalesce(min(back), (select count(*) + 1 from r)) as b from r where res <> (select res from last_res))
  select jsonb_build_object(
    'all', jsonb_build_object('wins', count(*) filter (where res = 'win'), 'losses', count(*) filter (where res = 'loss'), 'draws', count(*) filter (where res = 'draw')),
    'tournament', jsonb_build_object('wins', count(*) filter (where res = 'win' and not is_duel), 'losses', count(*) filter (where res = 'loss' and not is_duel), 'draws', count(*) filter (where res = 'draw' and not is_duel)),
    'duel', jsonb_build_object('wins', count(*) filter (where res = 'win' and is_duel), 'losses', count(*) filter (where res = 'loss' and is_duel), 'draws', count(*) filter (where res = 'draw' and is_duel)),
    'streak', jsonb_build_object(
      'kind', (select case when res = 'draw' then null else res end from last_res),
      'n', case when (select res from last_res) in ('win', 'loss') then (select b - 1 from cut) else 0 end),
    'best_streak', public.best_win_streak(p_player))
  from r
$$;

-- ───────────────────────── Deck usado (RF-95) ─────────────────────────
alter table public.registrations
  add column deck_id uuid references public.decks (id) on delete set null;

-- Deck de cada jugador en un duelo. Lo pone quien reta (el del reto) y cada jugador el suyo.
create table public.match_decks (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  deck_id uuid not null references public.decks (id) on delete cascade,
  primary key (match_id, player_id)
);
create index match_decks_deck on public.match_decks (deck_id);
alter table public.match_decks enable row level security;
create policy "ver decks de partidas" on public.match_decks for select to authenticated using (true);

-- El deck del reto pasa al duelo cuando se crea la partida.
create or replace function public.match_deck_from_challenge()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c challenges;
begin
  select * into c from challenges where id = new.challenge_id;
  if c.deck_id is not null and exists (select 1 from decks where id = c.deck_id and owner_id = c.from_id) then
    insert into match_decks (match_id, player_id, deck_id) values (new.id, c.from_id, c.deck_id) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger matches_deck_from_challenge after insert on public.matches
  for each row when (new.challenge_id is not null) execute function public.match_deck_from_challenge();

-- Cada jugador indica (o quita, con null) el deck con el que jugó un duelo.
create or replace function public.set_match_deck(p_match uuid, p_deck uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m matches;
begin
  perform public.require_active();
  select * into m from matches where id = p_match;
  if not found or me not in (m.player1_id, coalesce(m.player2_id, m.player1_id)) then
    raise exception 'Ese duelo no es tuyo.' using errcode = '42501';
  end if;
  if m.challenge_id is null then
    raise exception 'En los torneos, el deck se elige en tu inscripción.';
  end if;
  if p_deck is null then
    delete from match_decks where match_id = p_match and player_id = me;
    return;
  end if;
  if not exists (select 1 from decks where id = p_deck and owner_id = me) then
    raise exception 'Ese deck no es tuyo.' using errcode = '42501';
  end if;
  insert into match_decks (match_id, player_id, deck_id) values (p_match, me, p_deck)
  on conflict (match_id, player_id) do update set deck_id = excluded.deck_id;
end $$;

-- Deck de la inscripción. Se puede cambiar hasta que empieza el torneo.
create or replace function public.set_registration_deck(p_tournament uuid, p_deck uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  st tournament_status;
  dname text;
begin
  perform public.require_active();
  select status into st from tournaments where id = p_tournament;
  if st is null then raise exception 'Torneo no encontrado.'; end if;
  if st not in ('published', 'registration_closed') then
    raise exception 'El deck se puede cambiar solo hasta que empieza el torneo.';
  end if;
  if p_deck is not null then
    select name into dname from decks where id = p_deck and owner_id = me;
    if dname is null then raise exception 'Ese deck no es tuyo.' using errcode = '42501'; end if;
  end if;
  update registrations set deck_id = p_deck, deck_name = coalesce(dname, deck_name)
  where tournament_id = p_tournament and player_id = me;
  if not found then raise exception 'No estás inscrito en este torneo.'; end if;
end $$;

-- Victorias, derrotas y empates de cada deck (duelos y torneos confirmados).
create or replace view public.deck_records with (security_invoker = true) as
with used as (
  select md.match_id, md.player_id, md.deck_id from public.match_decks md
  union
  select m.id, r.player_id, r.deck_id
  from public.matches m
  join public.registrations r on r.tournament_id = m.tournament_id and r.player_id in (m.player1_id, m.player2_id)
  where r.deck_id is not null
)
select u.deck_id,
       count(*) filter (where g.mine > g.theirs)::integer as wins,
       count(*) filter (where g.mine < g.theirs)::integer as losses,
       count(*) filter (where g.mine = g.theirs)::integer as draws
from used u
join public.matches m on m.id = u.match_id and m.status = 'confirmed' and m.player2_id is not null
cross join lateral (select
  case when m.player1_id = u.player_id then m.player1_games else m.player2_games end as mine,
  case when m.player1_id = u.player_id then m.player2_games else m.player1_games end as theirs) g
group by u.deck_id;

-- Récord de una receta: el de su deck de origen y el de todos los decks copiados de ella.
create or replace function public.recipe_record(p_recipe uuid)
returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'wins', coalesce(sum(dr.wins), 0), 'losses', coalesce(sum(dr.losses), 0), 'draws', coalesce(sum(dr.draws), 0),
    'decks', count(distinct dr.deck_id))
  from deck_records dr
  where dr.deck_id in (
    select d.id from decks d where d.forked_from_recipe = p_recipe
    union select r.deck_id from recipes r where r.id = p_recipe and r.deck_id is not null)
$$;

-- ───────────────────────── Bloquear (RF-98) ─────────────────────────
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);
-- Privado: cada uno ve solo a quién ha bloqueado él.
alter table public.blocks enable row level security;
create policy "ver mis bloqueos" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "bloquear" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "desbloquear" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- ¿Hay un bloqueo entre los dos, en cualquier sentido? Solo para triggers y funciones
-- internas: nadie puede preguntar por los bloqueos de otros.
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- Lo mismo entre quien llama y otro jugador (para la RLS de follows).
create or replace function public.blocked_with_me(p_other uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_blocked((select auth.uid()), p_other)
$$;

-- No se reta ni se acepta un reto abierto entre jugadores bloqueados. El mensaje no dice
-- quién bloqueó a quién.
create or replace function public.challenges_block_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.to_id is not null and (tg_op = 'INSERT' or old.to_id is null) and public.is_blocked(new.from_id, new.to_id) then
    if exists (select 1 from blocks where blocker_id = coalesce(auth.uid(), new.from_id) and blocked_id in (new.from_id, new.to_id)) then
      raise exception 'Has bloqueado a este jugador. Desbloquéalo desde su perfil para jugar con él.';
    end if;
    raise exception 'No puedes jugar con este jugador.';
  end if;
  return new;
end $$;
create trigger challenges_block_guard before insert or update of to_id on public.challenges
  for each row execute function public.challenges_block_guard();

-- El aviso de reto abierto no llega a quien está bloqueado con quien reta.
create or replace function public.notifications_block_filter()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  author uuid;
begin
  select from_id into author from challenges where id::text = substring(new.url from '^/duelos/([0-9a-f-]{36})');
  if author is not null and public.is_blocked(author, new.user_id) then return null; end if;
  return new;
exception when others then
  return new;
end $$;
create trigger notifications_block_filter before insert on public.notifications
  for each row when (new.kind = 'open_challenge') execute function public.notifications_block_filter();

-- ───────────────────────── Seguir (RF-97) ─────────────────────────
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee on public.follows (followee_id);
alter table public.follows enable row level security;
create policy "ver seguidores" on public.follows for select to authenticated using (true);
create policy "seguir" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.blocked_with_me(followee_id));
create policy "dejar de seguir" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

-- Bloquear deja de seguirse en los dos sentidos.
create or replace function public.blocks_unfollow()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (follower_id = new.blocker_id and followee_id = new.blocked_id)
                        or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return null;
end $$;
create trigger blocks_unfollow after insert on public.blocks for each row execute function public.blocks_unfollow();

-- Aviso al seguido (new_follower), una vez por seguidor.
create or replace function public.notify_new_follower()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who text;
begin
  select alias into who from profiles where id = new.follower_id;
  if not exists (select 1 from notifications where user_id = new.followee_id and kind = 'new_follower'
                 and url = '/jugadores/' || who) then
    insert into notifications (user_id, kind, title, body, url)
    values (new.followee_id, 'new_follower', who || ' te sigue',
            'Verá en Inicio tus recetas, torneos ganados, insignias y duelos.', '/jugadores/' || who);
  end if;
  return null;
exception when others then
  raise warning 'notify_new_follower: %', sqlerrm;
  return null;
end $$;
create trigger follows_notify after insert on public.follows for each row execute function public.notify_new_follower();

-- ───────────────────────── Insignias (RF-96) ─────────────────────────
create table public.achievements (
  key text primary key,
  name text not null,
  description text not null,                            -- en pasado, para la ganada
  goal text not null,                                   -- qué hacer, para la que falta
  icon text not null,                                   -- nombre del icono de lucide
  tier text not null check (tier in ('bronce', 'plata', 'oro')),
  grp text not null,
  sort integer not null
);
alter table public.achievements enable row level security;
create policy "ver insignias" on public.achievements for select to authenticated using (true);

insert into public.achievements (key, name, description, goal, icon, tier, grp, sort) values
  ('primera_victoria', 'Primera victoria', 'Ganó su primera partida.', 'Gana tu primera partida.', 'Swords', 'bronce', 'Partidas', 10),
  ('victorias_10', 'Curtido', 'Ganó 10 partidas.', 'Gana 10 partidas.', 'Medal', 'bronce', 'Partidas', 20),
  ('victorias_50', 'Veterano', 'Ganó 50 partidas.', 'Gana 50 partidas.', 'Medal', 'plata', 'Partidas', 30),
  ('victorias_100', 'Leyenda de la mesa', 'Ganó 100 partidas.', 'Gana 100 partidas.', 'Medal', 'oro', 'Partidas', 40),
  ('racha_5', 'En racha', 'Ganó 5 partidas seguidas.', 'Gana 5 partidas seguidas.', 'Flame', 'bronce', 'Partidas', 50),
  ('racha_10', 'Imparable', 'Ganó 10 partidas seguidas.', 'Gana 10 partidas seguidas.', 'Zap', 'oro', 'Partidas', 60),
  ('matagigantes', 'Matagigantes', 'Ganó a un rival con 200 de Elo más.', 'Gana a un rival con 200 de Elo más que tú.', 'Mountain', 'plata', 'Partidas', 70),
  ('elo_1600', 'Élite', 'Llegó a 1600 de Elo.', 'Llega a 1600 de Elo.', 'TrendingUp', 'plata', 'Partidas', 80),
  ('elo_1700', 'Gran maestro', 'Llegó a 1700 de Elo.', 'Llega a 1700 de Elo.', 'TrendingUp', 'oro', 'Partidas', 90),
  ('rivales_5', 'Duelista social', 'Jugó duelos contra 5 rivales distintos.', 'Juega duelos contra 5 rivales distintos.', 'Users', 'bronce', 'Duelos', 100),
  ('gestor_10', 'Mesa digital', 'Terminó 10 duelos con el gestor de duelo.', 'Termina 10 duelos con el gestor de duelo.', 'Calculator', 'bronce', 'Duelos', 110),
  ('primer_torneo', 'Debut', 'Terminó su primer torneo.', 'Termina tu primer torneo.', 'Ticket', 'bronce', 'Torneos', 120),
  ('top', 'Al top', 'Entró al top de un torneo.', 'Entra al top de un torneo.', 'Award', 'plata', 'Torneos', 130),
  ('campeon', 'Campeón', 'Ganó un torneo.', 'Gana un torneo.', 'Trophy', 'oro', 'Torneos', 140),
  ('tricampeon', 'Dinastía', 'Ganó 3 torneos.', 'Gana 3 torneos.', 'Crown', 'oro', 'Torneos', 150),
  ('invicto', 'Invicto', 'Ganó un torneo sin perder ninguna partida.', 'Gana un torneo sin perder ninguna partida.', 'Shield', 'oro', 'Torneos', 160),
  ('primera_receta', 'Chef', 'Publicó su primera receta.', 'Publica tu primera receta.', 'BookOpen', 'bronce', 'Recetas', 170),
  ('receta_copiada_10', 'Receta de culto', 'Una de sus recetas se copió 10 veces.', 'Consigue que copien 10 veces una de tus recetas.', 'Copy', 'plata', 'Recetas', 180),
  ('receta_likes_10', 'Favorita del público', 'Una de sus recetas llegó a 10 me gusta.', 'Consigue 10 me gusta en una de tus recetas.', 'Heart', 'plata', 'Recetas', 190),
  ('seguidores_5', 'Popular', 'Le siguen 5 jugadores.', 'Consigue 5 seguidores.', 'UserPlus', 'bronce', 'Social', 200);

create table public.player_achievements (
  player_id uuid not null references public.profiles (id) on delete cascade,
  key text not null references public.achievements (key) on delete cascade,
  earned_at timestamptz not null default now(),
  -- Las repartidas al aplicar esta migración: no salen en la actividad ni avisan.
  backfilled boolean not null default false,
  primary key (player_id, key)
);
create index player_achievements_recent on public.player_achievements (earned_at desc);
alter table public.player_achievements enable row level security;
create policy "ver insignias ganadas" on public.player_achievements for select to authenticated using (true);

-- Revisa todas las condiciones y da las insignias que falten (idempotente). Con
-- p_backfill no avisa ni sale en la actividad. Devuelve cuántas dio.
create or replace function public.award_achievements(p_player uuid, p_backfill boolean default false)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  wins integer;
  earned text[] := '{}';
  k text;
  a achievements;
  given integer := 0;
begin
  if p_player is null then return 0; end if;
  select count(*) filter (where mine > theirs) into wins from player_results(p_player);

  if wins >= 1 then earned := array_append(earned, 'primera_victoria'); end if;
  if wins >= 10 then earned := array_append(earned, 'victorias_10'); end if;
  if wins >= 50 then earned := array_append(earned, 'victorias_50'); end if;
  if wins >= 100 then earned := array_append(earned, 'victorias_100'); end if;
  if wins >= 5 then
    declare best integer := best_win_streak(p_player);
    begin
      if best >= 5 then earned := array_append(earned, 'racha_5'); end if;
      if best >= 10 then earned := array_append(earned, 'racha_10'); end if;
    end;
  end if;
  if exists (
    select 1 from elo_history me
    join elo_history rv on rv.match_id = me.match_id and rv.player_id <> me.player_id
    join matches m on m.id = me.match_id
    where me.player_id = p_player and rv.elo_before >= me.elo_before + 200
      and (case when m.player1_id = p_player then m.player1_games > m.player2_games else m.player2_games > m.player1_games end)
  ) then earned := array_append(earned, 'matagigantes'); end if;
  if (select peak_elo from profiles where id = p_player) >= 1600 then earned := array_append(earned, 'elo_1600'); end if;
  if (select peak_elo from profiles where id = p_player) >= 1700 then earned := array_append(earned, 'elo_1700'); end if;
  if (select count(distinct rival_id) from player_results(p_player) where is_duel) >= 5 then earned := array_append(earned, 'rivales_5'); end if;
  if (select count(*) from duel_summaries s join matches m on m.id = s.match_id
      where m.status = 'confirmed' and p_player in (m.player1_id, m.player2_id)) >= 10 then earned := array_append(earned, 'gestor_10'); end if;

  if exists (select 1 from registrations r join tournaments t on t.id = r.tournament_id
             where r.player_id = p_player and t.status = 'finished' and r.final_position is not null) then
    earned := array_append(earned, 'primer_torneo');
  end if;
  if exists (select 1 from registrations r join tournaments t on t.id = r.tournament_id
             where r.player_id = p_player and t.status = 'finished' and r.final_position <= nullif(t.top_cut, 0)) then
    earned := array_append(earned, 'top');
  end if;
  if (select count(*) from registrations r join tournaments t on t.id = r.tournament_id
      where r.player_id = p_player and t.status = 'finished' and r.final_position = 1) >= 1 then earned := array_append(earned, 'campeon'); end if;
  if (select count(*) from registrations r join tournaments t on t.id = r.tournament_id
      where r.player_id = p_player and t.status = 'finished' and r.final_position = 1) >= 3 then earned := array_append(earned, 'tricampeon'); end if;
  if exists (
    select 1 from registrations r join tournaments t on t.id = r.tournament_id
    where r.player_id = p_player and t.status = 'finished' and r.final_position = 1
      and not exists (select 1 from matches m where m.tournament_id = t.id and m.status = 'confirmed'
                      and m.player2_id is not null and p_player in (m.player1_id, m.player2_id)
                      and (case when m.player1_id = p_player then m.player1_games < m.player2_games else m.player2_games < m.player1_games end))
  ) then earned := array_append(earned, 'invicto'); end if;

  if exists (select 1 from recipes where author_id = p_player) then earned := array_append(earned, 'primera_receta'); end if;
  if exists (select 1 from recipes where author_id = p_player and copies >= 10) then earned := array_append(earned, 'receta_copiada_10'); end if;
  if exists (select 1 from recipes r where r.author_id = p_player
             and (select count(*) from recipe_likes l where l.recipe_id = r.id) >= 10) then earned := array_append(earned, 'receta_likes_10'); end if;
  if (select count(*) from follows where followee_id = p_player) >= 5 then earned := array_append(earned, 'seguidores_5'); end if;

  foreach k in array earned loop
    insert into player_achievements (player_id, key, backfilled) values (p_player, k, p_backfill)
    on conflict do nothing;
    if found then
      given := given + 1;
      if not p_backfill then
        select * into a from achievements where key = k;
        insert into notifications (user_id, kind, title, body, url)
        values (p_player, 'achievement_earned', 'Nueva insignia: ' || a.name,
                a.description || ' Mírala en tu perfil.', '/perfil#insignias');
      end if;
    end if;
  end loop;
  return given;
end $$;

-- Triggers que reparten insignias. Nunca rompen lo que los dispara.
create or replace function public.achievements_trigger()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'matches' then
    perform award_achievements(new.player1_id);
    perform award_achievements(new.player2_id);
  elsif tg_table_name = 'elo_history' then
    perform award_achievements(new.player_id);
  elsif tg_table_name = 'registrations' then
    perform award_achievements(new.player_id);
  elsif tg_table_name = 'tournaments' then
    perform award_achievements(r.player_id) from registrations r where r.tournament_id = new.id;
  elsif tg_table_name = 'recipes' then
    perform award_achievements(new.author_id);
  elsif tg_table_name = 'recipe_likes' then
    perform award_achievements((select author_id from recipes where id = new.recipe_id));
  elsif tg_table_name = 'follows' then
    perform award_achievements(new.followee_id);
  elsif tg_table_name = 'duel_summaries' then
    perform award_achievements(m.player1_id), award_achievements(m.player2_id) from matches m where m.id = new.match_id;
  end if;
  return null;
exception when others then
  raise warning 'achievements_trigger (%): %', tg_table_name, sqlerrm;
  return null;
end $$;

create trigger matches_achievements after update of status on public.matches
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function public.achievements_trigger();
create trigger elo_history_achievements after insert on public.elo_history
  for each row execute function public.achievements_trigger();
create trigger registrations_achievements after update of final_position on public.registrations
  for each row when (new.final_position is not null) execute function public.achievements_trigger();
create trigger tournaments_achievements after update of status on public.tournaments
  for each row when (new.status = 'finished' and old.status is distinct from 'finished')
  execute function public.achievements_trigger();
create trigger recipes_achievements after insert or update of copies on public.recipes
  for each row execute function public.achievements_trigger();
create trigger recipe_likes_achievements after insert on public.recipe_likes
  for each row execute function public.achievements_trigger();
create trigger follows_achievements after insert on public.follows
  for each row execute function public.achievements_trigger();
create trigger duel_summaries_achievements after insert on public.duel_summaries
  for each row execute function public.achievements_trigger();

-- Las partidas, torneos y recetas de antes también cuentan (sin avisos).
select public.award_achievements(id, true) from public.profiles;

-- ───────────────────────── Actividad (RF-97) ─────────────────────────
-- Lo último de los jugadores que sigues: recetas publicadas, torneos ganados, insignias
-- y duelos confirmados. Con la RLS de quien llama.
create or replace function public.activity_feed(p_limit integer default 30)
returns table (at timestamptz, actor_id uuid, actor_alias text, actor_avatar text, kind text, label text, detail text, url text)
language sql stable set search_path = public as $$
  with f as (select followee_id as id from follows where follower_id = (select auth.uid())),
  items as (
    select r.published_at as at, r.author_id as actor, 'recipe'::text as kind, r.title as label,
           r.archetype as detail, '/recetas/' || r.id as url
    from recipes r where r.author_id in (select id from f) and r.unpublished_at is null
    union all
    select (select max(m.confirmed_at) from matches m where m.tournament_id = t.id), rg.player_id, 'title', t.name,
           null, '/torneos/' || t.id
    from registrations rg join tournaments t on t.id = rg.tournament_id
    where rg.player_id in (select id from f) and rg.final_position = 1 and t.status = 'finished'
    union all
    select pa.earned_at, pa.player_id, 'achievement', a.name, a.icon, null
    from player_achievements pa join achievements a on a.key = pa.key
    where pa.player_id in (select id from f) and not pa.backfilled
    union all
    select m.confirmed_at, w.id, 'duel',
           (select alias from profiles where id = case when w.id = m.player1_id then m.player2_id else m.player1_id end),
           greatest(m.player1_games, m.player2_games) || '-' || least(m.player1_games, m.player2_games),
           '/duelos/' || m.challenge_id
    from matches m
    cross join lateral (select case when m.player1_games > m.player2_games then m.player1_id else m.player2_id end as id) w
    where m.challenge_id is not null and m.status = 'confirmed' and m.player1_games <> m.player2_games
      and (m.player1_id in (select id from f) or m.player2_id in (select id from f))
  )
  select i.at, i.actor, p.alias, p.avatar_url, i.kind, i.label, i.detail,
         coalesce(i.url, '/jugadores/' || p.alias || '#insignias')
  from items i join profiles p on p.id = i.actor
  where i.at is not null
  order by i.at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;

-- ───────────────────────── Funciones ─────────────────────────
revoke execute on function public.player_results, public.best_win_streak, public.player_record,
  public.set_match_deck, public.set_registration_deck, public.recipe_record, public.is_blocked, public.blocked_with_me,
  public.activity_feed, public.award_achievements, public.achievements_trigger,
  public.match_deck_from_challenge, public.challenges_block_guard, public.notifications_block_filter,
  public.blocks_unfollow, public.notify_new_follower from public, anon;
revoke execute on function public.is_blocked, public.award_achievements, public.achievements_trigger, public.match_deck_from_challenge,
  public.challenges_block_guard, public.notifications_block_filter, public.blocks_unfollow,
  public.notify_new_follower from authenticated;
grant execute on function public.player_results, public.best_win_streak, public.player_record,
  public.set_match_deck, public.set_registration_deck, public.recipe_record, public.blocked_with_me,
  public.activity_feed to authenticated;
