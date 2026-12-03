-- Ajustes de los duelos tras la revisión del PR (sigue a 20261219000000_duelos.sql).
--
-- 1. Visibilidad: un duelo sin confirmar solo lo ven sus dos jugadores y los admins; ya
--    confirmado es público como cualquier partida (sale en el historial y el cara a cara),
--    y también su reto, para que el enlace al duelo no dé 404.
-- 2. Las funciones de torneo (report_result, confirm_result, admin_set_result…) y las
--    escrituras directas no pueden cambiar un duelo: solo las funciones de duelos, que
--    pasan por lock_duel().
-- 3. Un admin solo decide un duelo con resultado reportado o en disputa.
-- 4. Concurrencia: tope semanal y retos cruzados serializados por pareja, filas de Elo
--    bloqueadas en orden fijo y el mismo orden reto → partida al anular.
-- 5. report_duel: el rival no puede pisar el resultado (lo confirma o lo disputa) y
--    repetir el mismo marcador no vuelve a avisar.

-- ───────────────────────── 1. Visibilidad ─────────────────────────
drop policy "leer partidas" on public.matches;
create policy "leer partidas" on public.matches for select to authenticated
  using (challenge_id is null or status = 'confirmed'
         or (select auth.uid()) in (player1_id, player2_id) or public.is_admin());

drop policy "ver mis retos" on public.challenges;
create policy "ver mis retos" on public.challenges for select to authenticated
  using ((select auth.uid()) in (from_id, to_id) or public.is_admin()
         or exists (select 1 from public.matches m where m.challenge_id = challenges.id and m.status = 'confirmed'));

-- ───────────────────────── 2. Solo las funciones de duelos ─────────────────────────
-- lock_duel() marca la transacción; el trigger rechaza cualquier otro cambio de un duelo.
create or replace function public.lock_duel(p_match uuid)
returns matches language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match for update;
  if not found or m.challenge_id is null then raise exception 'Duelo no encontrado'; end if;
  perform set_config('app.duel_rpc', 'on', true);
  return m;
end $$;

create or replace function public.guard_duel_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('app.duel_rpc', true) is distinct from 'on' then
    raise exception 'Esta partida es un duelo amistoso: se gestiona desde la pantalla del duelo';
  end if;
  return new;
end $$;

create trigger matches_guard_duel
  before update on public.matches
  for each row when (old.challenge_id is not null)
  execute function public.guard_duel_update();

-- ───────────────────────── 3 y 4. Admin ─────────────────────────
create or replace function public.admin_resolve_duel(p_match uuid, p_player1_games int, p_player2_games int)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_admin();
  m := public.lock_duel(p_match);
  if auth.uid() in (m.player1_id, m.player2_id) then
    raise exception 'No puedes decidir un duelo en el que juegas: lo confirma tu rival u otro admin';
  end if;
  if m.status not in ('reported', 'disputed') then
    raise exception 'Solo se decide un duelo con resultado reportado o en disputa';
  end if;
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

-- Bloquea el reto antes que la partida, en el mismo orden que cancel_challenge().
create or replace function public.admin_void_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  m matches;
begin
  perform public.require_admin();
  select challenge_id into cid from matches where id = p_match;
  if cid is null then raise exception 'Duelo no encontrado'; end if;
  perform 1 from challenges where id = cid for update;
  m := public.lock_duel(p_match);
  if auth.uid() in (m.player1_id, m.player2_id) then
    raise exception 'No puedes decidir un duelo en el que juegas: lo confirma tu rival u otro admin';
  end if;
  if m.status not in ('reported', 'disputed') then
    raise exception 'Solo se anula un duelo con resultado reportado o en disputa';
  end if;
  delete from matches where id = m.id;
  update challenges set status = 'cancelled' where id = m.challenge_id;
  insert into notifications (user_id, kind, title, body, url)
  select u, 'duel_cancelled', 'Un admin anuló vuestro duelo', 'No cuenta para nada.', '/duelos/' || m.challenge_id
  from unnest(array[m.player1_id, m.player2_id]) u;
end $$;

-- ───────────────────────── 4. Concurrencia ─────────────────────────
-- Dos confirmaciones de la misma pareja a la vez esperan una a otra antes de contar.
create or replace function public.duel_elo_cap()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap int;
begin
  perform pg_advisory_xact_lock(hashtext('duel-pair:' || least(new.player1_id, new.player2_id)::text
                                         || greatest(new.player1_id, new.player2_id)::text));
  select duel_weekly_cap into cap from app_settings;
  new.counts_for_elo := public.duels_with_elo(new.player1_id, new.player2_id, coalesce(new.confirmed_at, now()), new.id) < cap;
  return new;
end $$;

-- Igual que antes, pero bloquea los dos perfiles en orden de id para no cruzarse.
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
  perform 1 from profiles where id in (m.player1_id, m.player2_id) order by id for update;
  select * into a from profiles where id = m.player1_id;
  select * into b from profiles where id = m.player2_id;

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

-- Igual que antes, con un bloqueo más por pareja: dos retos cruzados a la vez no pasan los dos.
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
  perform pg_advisory_xact_lock(hashtext('challenge-pair:' || least(me, p_to)::text || greatest(me, p_to)::text));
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

-- ───────────────────────── 5. Reportar ─────────────────────────
create or replace function public.report_duel(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  rival uuid;
  me_alias text;
  p1 int;
  p2 int;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if me not in (m.player1_id, m.player2_id) then raise exception 'No juegas este duelo'; end if;
  if m.status not in ('pending', 'reported') then raise exception 'El duelo ya está cerrado'; end if;
  if m.status = 'reported' and m.reported_by <> me then
    raise exception 'Tu rival ya puso el resultado: confírmalo o dispútalo';
  end if;
  perform public.check_duel_score(m.best_of, p_my_games, p_their_games);

  p1 := case when me = m.player1_id then p_my_games else p_their_games end;
  p2 := case when me = m.player1_id then p_their_games else p_my_games end;
  -- El mismo marcador otra vez (un doble toque, un reintento): nada que cambiar ni avisar.
  if m.status = 'reported' and m.player1_games = p1 and m.player2_games = p2 then return; end if;

  update matches set
    player1_games = p1, player2_games = p2,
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

revoke execute on function public.guard_duel_update(), public.lock_duel(uuid), public.duel_elo_cap()
  from public, anon, authenticated;
