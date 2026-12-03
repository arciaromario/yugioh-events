-- Duelos amistosos con Elo (RF-79 a RF-84 de docs/extension-jugador.html).
--
-- Un jugador reta a otro (Bo1 o Bo3); el retado acepta o rechaza, y al aceptar se crea
-- una partida en `matches` sin torneo ni ronda, enlazada al reto. El reporte, la
-- confirmación y la disputa son como en los torneos, y al confirmar se aplica el Elo con
-- la misma apply_elo(). Los avisos de cada paso llevan su enlace al duelo (columna url) y
-- salen también como notificación push. recalc_elo() reproduce los duelos junto a las partidas de torneo.
--
-- Para que el Elo siga siendo justo, como mucho `duel_weekly_cap` duelos con Elo por
-- semana entre la misma pareja: los siguientes quedan en el historial sin mover el Elo.
-- Lo decide un trigger al confirmar, así vale para cualquier camino que confirme.

-- ───────────────────────── Ajustes ─────────────────────────
alter table public.app_settings
  add column duel_weekly_cap int not null default 3 check (duel_weekly_cap between 0 and 50),
  add column challenge_ttl_hours int not null default 48 check (challenge_ttl_hours between 1 and 336),
  add column max_pending_challenges int not null default 5 check (max_pending_challenges between 1 and 50);

-- ───────────────────────── Retos ─────────────────────────
create type public.challenge_status as enum ('pending', 'accepted', 'declined', 'cancelled', 'expired');

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  best_of smallint not null check (best_of in (1, 3)),
  message text check (char_length(message) <= 200),
  deck_id uuid references public.decks (id) on delete set null,   -- deck de quien reta (opcional)
  rematch_of uuid references public.challenges (id) on delete set null,
  status public.challenge_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  expires_at timestamptz not null,
  check (from_id <> to_id)
);
create index challenges_to on public.challenges (to_id, status);
create index challenges_from on public.challenges (from_id, status);

alter table public.challenges enable row level security;
-- Cada reto lo ven sus dos jugadores (y los admins). Nadie escribe directamente: solo las RPC.
create policy "ver mis retos" on public.challenges for select to authenticated
  using ((select auth.uid()) in (from_id, to_id) or public.is_admin());

alter publication supabase_realtime add table public.challenges;

-- ───────────────────────── Partidas sin torneo ─────────────────────────
alter table public.matches
  alter column round_id drop not null,
  alter column tournament_id drop not null,
  alter column table_number drop not null,
  add column challenge_id uuid unique references public.challenges (id) on delete cascade,
  add column best_of smallint check (best_of in (1, 3)),
  add column counts_for_elo boolean not null default true,
  add constraint matches_tournament_or_duel check (
    (challenge_id is null and tournament_id is not null and round_id is not null and table_number is not null)
    or (challenge_id is not null and tournament_id is null and round_id is null
        and best_of is not null and player2_id is not null)
  );
create index matches_duels on public.matches (least(player1_id, player2_id), greatest(player1_id, player2_id), confirmed_at)
  where challenge_id is not null;

-- Los avisos de partidas de torneo (emparejada, reportada, resuelta) no valen para un
-- duelo, que no tiene torneo ni ronda: los duelos crean los suyos en sus funciones.
drop trigger matches_notify on public.matches;
create trigger matches_notify
  after insert or update on public.matches
  for each row when (new.tournament_id is not null)
  execute function public.notify_match_events();

-- El top solo avanza con partidas de torneo: un duelo no tiene ronda.
drop trigger matches_advance_top on public.matches;
create trigger matches_advance_top
  after update of status on public.matches
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed' and new.round_id is not null)
  execute function public.advance_top();

-- Duelos con Elo de una pareja en los 7 días anteriores a `p_at`, sin contar `p_except`.
create or replace function public.duels_with_elo(p_a uuid, p_b uuid, p_at timestamptz, p_except uuid default null)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from matches x
  where x.challenge_id is not null and x.status = 'confirmed' and x.counts_for_elo
    and least(x.player1_id, x.player2_id) = least(p_a, p_b)
    and greatest(x.player1_id, x.player2_id) = greatest(p_a, p_b)
    and x.confirmed_at > p_at - interval '7 days' and x.confirmed_at <= p_at
    and x.id is distinct from p_except
$$;

-- Al confirmar un duelo decide si cuenta para el Elo (tope semanal por pareja, RF-83).
create or replace function public.duel_elo_cap()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap int;
begin
  select duel_weekly_cap into cap from app_settings;
  new.counts_for_elo := public.duels_with_elo(new.player1_id, new.player2_id, coalesce(new.confirmed_at, now()), new.id) < cap;
  return new;
end $$;

create trigger matches_duel_elo_cap
  before update of status on public.matches
  for each row when (new.challenge_id is not null and new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function public.duel_elo_cap();

-- apply_elo de siempre, salvo que un duelo por encima del tope no cuenta.
create or replace function public.apply_elo(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  s app_settings;
  a profiles;
  b profiles;
  exp_a float8;
  score_a float8;
  k_a int;
  k_b int;
  new_a int;
  new_b int;
begin
  select * into m from matches where id = p_match;
  if m.player2_id is null or m.status <> 'confirmed' or m.walkover or not m.counts_for_elo then return; end if;
  if exists (select 1 from elo_history where match_id = p_match) then return; end if;

  select * into s from app_settings;
  select * into a from profiles where id = m.player1_id for update;
  select * into b from profiles where id = m.player2_id for update;

  score_a := case when m.player1_games > m.player2_games then 1
                  when m.player1_games < m.player2_games then 0 else 0.5 end;
  exp_a := 1 / (1 + power(10, (b.elo - a.elo) / 400.0));
  k_a := case when a.matches_played < s.provisional_games then s.k_provisional else s.k_base end;
  k_b := case when b.matches_played < s.provisional_games then s.k_provisional else s.k_base end;
  new_a := a.elo + round(k_a * (score_a - exp_a));
  new_b := b.elo + round(k_b * ((1 - score_a) - (1 - exp_a)));

  update profiles set elo = new_a, peak_elo = greatest(peak_elo, new_a), matches_played = matches_played + 1
    where id = a.id;
  update profiles set elo = new_b, peak_elo = greatest(peak_elo, new_b), matches_played = matches_played + 1
    where id = b.id;
  insert into elo_history (match_id, player_id, elo_before, elo_after) values
    (p_match, a.id, a.elo, new_a), (p_match, b.id, b.elo, new_b);
end $$;

-- ───────────────────────── Funciones de los retos ─────────────────────────

-- Duelos con Elo que te quedan esta semana contra un rival (para avisar antes de retar).
create or replace function public.duel_elo_left(p_rival uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, s.duel_weekly_cap - public.duels_with_elo(auth.uid(), p_rival, now()))
  from app_settings s
$$;

-- Marca como caducados los retos sin respuesta y avisa a quien retó. La llama pg_cron.
create or replace function public.expire_challenges()
returns void language plpgsql security definer set search_path = public as $$
begin
  with gone as (
    update challenges set status = 'expired', responded_at = now()
    where status = 'pending' and expires_at <= now()
    returning id, from_id, to_id
  )
  insert into notifications (user_id, kind, title, body, url)
  select g.from_id, 'challenge_expired', 'Reto caducado',
         format('%s no respondió a tu reto a tiempo.', p.alias), '/duelos/' || g.id
  from gone g join profiles p on p.id = g.to_id;
end $$;

select cron.schedule('caducar-retos', '*/5 * * * *', $$select public.expire_challenges()$$);

create or replace function public.send_challenge(
  p_to uuid, p_best_of int, p_message text default null, p_deck uuid default null, p_rematch_of uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  me_alias text;
  rival profiles;
  s app_settings;
  msg text := nullif(btrim(p_message), '');
  cid uuid;
begin
  perform public.require_active();
  if p_to = me then raise exception 'No puedes retarte a ti mismo'; end if;
  select * into rival from profiles where id = p_to;
  if not found or not rival.is_active then raise exception 'Ese jugador no existe o tiene la cuenta desactivada'; end if;
  if p_best_of is null or p_best_of not in (1, 3) then raise exception 'El formato tiene que ser Bo1 o Bo3'; end if;
  if char_length(msg) > 200 then raise exception 'El mensaje no puede pasar de 200 caracteres'; end if;
  if p_deck is not null and not exists (select 1 from decks where id = p_deck and owner_id = me) then
    raise exception 'Ese deck no es tuyo';
  end if;

  select * into s from app_settings;
  perform pg_advisory_xact_lock(hashtext('challenges:' || me::text));
  if (select count(*) from challenges where from_id = me and status = 'pending' and expires_at > now())
     >= s.max_pending_challenges then
    raise exception 'Ya tienes % retos sin respuesta. Espera a que respondan o cancela alguno', s.max_pending_challenges;
  end if;
  if exists (
    select 1 from challenges c left join matches m on m.challenge_id = c.id
    where ((c.from_id = me and c.to_id = p_to) or (c.from_id = p_to and c.to_id = me))
      and ((c.status = 'pending' and c.expires_at > now()) or (c.status = 'accepted' and m.status <> 'confirmed'))
  ) then
    raise exception 'Ya tienes un reto o un duelo sin terminar con %', rival.alias;
  end if;

  insert into challenges (from_id, to_id, best_of, message, deck_id, rematch_of, expires_at)
  values (me, p_to, p_best_of, msg, p_deck, p_rematch_of, now() + make_interval(hours => s.challenge_ttl_hours))
  returning id into cid;

  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  values (p_to, 'challenge_received', format('%s te reta a un duelo', me_alias),
          format('Bo%s%s', p_best_of, coalesce(' · «' || msg || '»', '')), '/duelos/' || cid);
  return cid;
end $$;

-- Aceptar crea la partida del duelo; rechazar solo cierra el reto. Devuelve el id del reto.
create or replace function public.respond_challenge(p_challenge uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c challenges;
  me_alias text;
begin
  perform public.require_active();
  select * into c from challenges where id = p_challenge for update;
  if not found or c.to_id <> auth.uid() then raise exception 'Este reto no es para ti'; end if;
  if c.status <> 'pending' then raise exception 'Este reto ya no está pendiente'; end if;
  if c.expires_at <= now() then raise exception 'El reto ha caducado'; end if;
  select alias into me_alias from profiles where id = c.to_id;

  if p_accept then
    if not exists (select 1 from profiles where id = c.from_id and is_active) then
      raise exception 'Quien te retó ya no tiene la cuenta activa';
    end if;
    insert into matches (player1_id, player2_id, challenge_id, best_of)
    values (c.from_id, c.to_id, c.id, c.best_of);
    update challenges set status = 'accepted', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (c.from_id, 'challenge_accepted', format('%s aceptó tu reto', me_alias),
            'Cuando terminéis, uno de los dos pone el resultado y el otro lo confirma.', '/duelos/' || c.id);
  else
    update challenges set status = 'declined', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (c.from_id, 'challenge_declined', format('%s rechazó tu reto', me_alias), null, '/duelos/' || c.id);
  end if;
  return c.id;
end $$;

-- Retirar un reto sin respuesta (quien retó) o anular un duelo aceptado que aún no tiene
-- resultado (cualquiera de los dos).
create or replace function public.cancel_challenge(p_challenge uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c challenges;
  m matches;
  me uuid := auth.uid();
  me_alias text;
  other uuid;
begin
  perform public.require_active();
  select * into c from challenges where id = p_challenge for update;
  if not found or me not in (c.from_id, c.to_id) then raise exception 'Este reto no es tuyo'; end if;
  other := case when me = c.from_id then c.to_id else c.from_id end;
  select alias into me_alias from profiles where id = me;

  if c.status = 'pending' then
    if me <> c.from_id then raise exception 'Para no jugar, rechaza el reto'; end if;
    update challenges set status = 'cancelled', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (other, 'challenge_cancelled', format('%s retiró su reto', me_alias), null, '/duelos/' || c.id);
  elsif c.status = 'accepted' then
    select * into m from matches where challenge_id = c.id for update;
    if m.status <> 'pending' then
      raise exception 'Ya hay un resultado reportado: confírmalo o dispútalo';
    end if;
    delete from matches where id = m.id;
    update challenges set status = 'cancelled' where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (other, 'duel_cancelled', format('%s anuló el duelo', me_alias), 'No se jugó o no llegó a tener resultado.', '/duelos/' || c.id);
  else
    raise exception 'Este reto ya está cerrado';
  end if;
end $$;

-- Valida un marcador de duelo: sin empates y con las victorias que pide el formato.
create or replace function public.check_duel_score(p_best_of int, p_a int, p_b int)
returns void language plpgsql immutable set search_path = public as $$
begin
  if p_a = p_b then raise exception 'No hay empates: el duelo tiene que tener un ganador'; end if;
  if least(p_a, p_b) < 0 or greatest(p_a, p_b) <> (p_best_of + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', p_best_of;
  end if;
end $$;

-- Duelo de una partida, bloqueado para actualizarlo. Falla si no es un duelo.
create or replace function public.lock_duel(p_match uuid)
returns matches language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match for update;
  if not found or m.challenge_id is null then raise exception 'Duelo no encontrado'; end if;
  return m;
end $$;

create or replace function public.report_duel(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  rival uuid;
  me_alias text;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if me not in (m.player1_id, m.player2_id) then raise exception 'No juegas este duelo'; end if;
  if m.status not in ('pending', 'reported') then raise exception 'El duelo ya está cerrado'; end if;
  perform public.check_duel_score(m.best_of, p_my_games, p_their_games);

  update matches set
    player1_games = case when me = m.player1_id then p_my_games else p_their_games end,
    player2_games = case when me = m.player1_id then p_their_games else p_my_games end,
    status = 'reported', reported_by = me, reported_at = now()
  where id = p_match;

  rival := case when me = m.player1_id then m.player2_id else m.player1_id end;
  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  values (rival, 'duel_reported', 'Confirma el resultado del duelo',
          format('%s dice que %s %s-%s. Confírmalo o dispútalo.', me_alias,
                 case when p_their_games > p_my_games then 'ganaste' else 'perdiste' end,
                 p_their_games, p_my_games),
          '/duelos/' || m.challenge_id);
end $$;

create or replace function public.confirm_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  me_alias text;
  counted boolean;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if m.status <> 'reported' then raise exception 'No hay resultado pendiente de confirmar'; end if;
  if me not in (m.player1_id, m.player2_id) or me = m.reported_by then
    raise exception 'Solo tu rival puede confirmar este resultado';
  end if;
  update matches set status = 'confirmed', confirmed_at = now() where id = p_match
    returning counts_for_elo into counted;
  perform public.apply_elo(p_match);

  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  values (m.reported_by, 'duel_confirmed', format('%s confirmó el duelo', me_alias),
          case when counted then 'El Elo ya está actualizado.'
               else 'No cuenta para el Elo: ya jugasteis los duelos con Elo de esta semana.' end,
          '/duelos/' || m.challenge_id);
end $$;

create or replace function public.dispute_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  me_alias text;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if m.status <> 'reported' or me not in (m.player1_id, m.player2_id) or me = m.reported_by then
    raise exception 'No puedes disputar este duelo';
  end if;
  update matches set status = 'disputed' where id = p_match;

  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  select u, 'duel_disputed',
         case when u = m.reported_by then format('%s disputó el resultado', me_alias)
              else 'Duelo en disputa' end,
         'Un admin decidirá el resultado.', '/duelos/' || m.challenge_id
  from (select m.reported_by as u
        union select id from profiles
              where role = 'admin' and is_active and id not in (m.player1_id, m.player2_id)) t;
end $$;

-- Un admin que no juega el duelo fija el resultado (disputas o duelos atascados).
create or replace function public.admin_resolve_duel(p_match uuid, p_player1_games int, p_player2_games int)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_admin();
  m := public.lock_duel(p_match);
  if auth.uid() in (m.player1_id, m.player2_id) then
    raise exception 'No puedes decidir un duelo en el que juegas: lo confirma tu rival u otro admin';
  end if;
  if m.status = 'confirmed' then raise exception 'El duelo ya está confirmado'; end if;
  perform public.check_duel_score(m.best_of, p_player1_games, p_player2_games);

  update matches set
    player1_games = p_player1_games, player2_games = p_player2_games, status = 'confirmed',
    reported_by = coalesce(reported_by, auth.uid()), reported_at = coalesce(reported_at, now()),
    confirmed_at = now()
  where id = p_match;
  perform public.apply_elo(p_match);

  insert into notifications (user_id, kind, title, body, url)
  select u, 'duel_resolved', 'Un admin cerró vuestro duelo',
         format('Resultado final: %s-%s.',
                case when u = m.player1_id then p_player1_games else p_player2_games end,
                case when u = m.player1_id then p_player2_games else p_player1_games end),
         '/duelos/' || m.challenge_id
  from unnest(array[m.player1_id, m.player2_id]) u;
end $$;

-- Un admin anula un duelo sin confirmar (p. ej. una disputa de un duelo que no se jugó).
create or replace function public.admin_void_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_admin();
  m := public.lock_duel(p_match);
  if auth.uid() in (m.player1_id, m.player2_id) then
    raise exception 'No puedes decidir un duelo en el que juegas: lo confirma tu rival u otro admin';
  end if;
  if m.status = 'confirmed' then raise exception 'El duelo ya está confirmado'; end if;
  delete from matches where id = m.id;
  update challenges set status = 'cancelled' where id = m.challenge_id;
  insert into notifications (user_id, kind, title, body, url)
  select u, 'duel_cancelled', 'Un admin anuló vuestro duelo', 'No cuenta para nada.', '/duelos/' || m.challenge_id
  from unnest(array[m.player1_id, m.player2_id]) u;
end $$;

-- ───────────────────────── Permisos ─────────────────────────
revoke execute on function public.duels_with_elo(uuid, uuid, timestamptz, uuid), public.duel_elo_cap(),
  public.expire_challenges(), public.check_duel_score(int, int, int), public.lock_duel(uuid)
  from public, anon, authenticated;
grant execute on function
  public.duel_elo_left(uuid),
  public.send_challenge(uuid, int, text, uuid, uuid),
  public.respond_challenge(uuid, boolean),
  public.cancel_challenge(uuid),
  public.report_duel(uuid, int, int),
  public.confirm_duel(uuid),
  public.dispute_duel(uuid),
  public.admin_resolve_duel(uuid, int, int),
  public.admin_void_duel(uuid)
  to authenticated;
