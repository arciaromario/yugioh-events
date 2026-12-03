-- Organizar torneos y administración separadas (RF-58 a RF-78).
--
-- · tournament_staff: dueño y co-organizadores de cada torneo (RF-60, RF-68).
-- · can_manage_tournament(): sustituye a require_admin() en las funciones de torneo.
-- · audit_log: historial de cada torneo y bitácora de administración (RF-69, RF-78).
--   Solo lo escriben las funciones de servidor; nadie lo edita ni lo borra (RNF-18).
-- · Las escrituras que antes se hacían directamente en las tablas (crear, publicar y
--   editar torneos, roles, cuentas, configuración, temporadas) pasan a RPC para poder
--   comprobar el permiso y dejar constancia en la bitácora (RNF-15).

-- ───────────────────────── Ajustes nuevos ─────────────────────────
-- Límites para organizadores (RF-70). No se aplican a los admins.
alter table public.app_settings
  add column organizer_max_open int not null default 3 check (organizer_max_open between 1 and 50),
  add column organizer_max_capacity int not null default 32 check (organizer_max_capacity between 4 and 64);

-- ───────────────────────── Roles ─────────────────────────
-- Organizador o admin con la cuenta activa.
create or replace function public.is_organizer()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('organizer', 'admin') and is_active);
$$;

-- ───────────────────────── Personal de cada torneo ─────────────────────────
create table public.tournament_staff (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('owner', 'co')),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
create unique index tournament_staff_one_owner on public.tournament_staff (tournament_id) where kind = 'owner';
create index on public.tournament_staff (user_id);

-- Los torneos que ya existen pasan a tener como dueño a quien los creó.
insert into public.tournament_staff (tournament_id, user_id, kind, added_by)
select id, created_by, 'owner', created_by from public.tournaments where created_by is not null;

alter table public.tournament_staff enable row level security;
create policy "leer organizadores" on public.tournament_staff for select to authenticated using (true);

-- Puede gestionar el torneo: cualquier admin, o su dueño o un co-organizador que siga
-- teniendo el rol y la cuenta activa (RF-60, RF-62).
create or replace function public.can_manage_tournament(p_tournament uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from tournament_staff s join profiles p on p.id = s.user_id
    where s.tournament_id = p_tournament and s.user_id = auth.uid()
      and p.is_active and p.role in ('organizer', 'admin'));
$$;

-- Dueño (o admin): cancelar el torneo y cambiar a los co-organizadores (RF-68).
create or replace function public.is_tournament_owner(p_tournament uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from tournament_staff s join profiles p on p.id = s.user_id
    where s.tournament_id = p_tournament and s.user_id = auth.uid() and s.kind = 'owner'
      and p.is_active and p.role in ('organizer', 'admin'));
$$;

create or replace function public.require_tournament_manager(p_tournament uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_tournament(p_tournament) then
    raise exception 'Solo los organizadores de este torneo pueden hacer esto';
  end if;
end $$;

create or replace function public.require_tournament_owner(p_tournament uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_tournament_owner(p_tournament) then
    raise exception 'Solo el dueño del torneo o un admin puede hacer esto';
  end if;
end $$;

-- Los borradores los ven sus organizadores y los admins.
drop policy if exists "leer torneos" on public.tournaments;
create policy "leer torneos" on public.tournaments for select to authenticated
  using (status <> 'draft' or public.can_manage_tournament(id));

-- Las escrituras directas de los admins se sustituyen por RPC con permiso por torneo.
drop policy if exists "admin torneos" on public.tournaments;
drop policy if exists "admin inscripciones" on public.registrations;
drop policy if exists "admin rondas" on public.rounds;
drop policy if exists "admin partidas" on public.matches;
drop policy if exists "admin ajustes" on public.app_settings;
drop policy if exists "admin temporadas" on public.seasons;

-- ───────────────────────── Bitácora ─────────────────────────
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id) on delete set null,
  scope text not null check (scope in ('platform', 'tournament')),
  tournament_id uuid references public.tournaments (id) on delete cascade,
  action text not null,
  detail jsonb not null default '{}'
);
create index on public.audit_log (tournament_id, created_at desc);
create index on public.audit_log (scope, created_at desc);

alter table public.audit_log enable row level security;
-- Los admins lo ven todo; los organizadores, lo de sus torneos.
create policy "leer bitácora" on public.audit_log for select to authenticated
  using (public.is_admin() or (tournament_id is not null and public.can_manage_tournament(tournament_id)));
-- Sin políticas de escritura: además se retiran los permisos, también al service_role.
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated, service_role;

-- Ni siquiera una función de servidor puede reescribir el pasado. Solo se permite la
-- cascada al borrar un torneo (la app no lo hace), que se lleva su historial, y vaciar
-- el autor al borrar una cuenta.
create or replace function public.audit_log_immutable()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 and not exists (select 1 from tournaments where id = old.tournament_id) then
    return old;
  end if;
  -- Al borrar una cuenta, el autor queda vacío (on delete set null); nada más cambia.
  if tg_op = 'UPDATE' and new.actor_id is null
     and (new.created_at, new.scope, new.tournament_id, new.action, new.detail)
         is not distinct from (old.created_at, old.scope, old.tournament_id, old.action, old.detail) then
    return new;
  end if;
  raise exception 'La bitácora no se puede modificar ni borrar';
end $$;

create trigger audit_log_no_update before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();
create or replace function public.log_action(p_scope text, p_tournament uuid, p_action text, p_detail jsonb)
returns void language sql security definer set search_path = public as $$
  insert into audit_log (actor_id, scope, tournament_id, action, detail)
  values (auth.uid(), p_scope, p_tournament, p_action, coalesce(p_detail, '{}'));
$$;

-- ───────────────────────── Nadie decide su propia partida (RF-61) ─────────────────────────
-- Puede fijar, validar o corregir el resultado quien gestiona el torneo y no juega esa
-- partida. Si quien la gestiona juega, solo un admin puede hacerlo, y solo como último
-- recurso: cuando no hay ningún otro admin activo ni otro organizador del torneo que no
-- juegue esa partida. Queda en el historial del torneo.
create or replace function public.can_decide_match(p_match uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match;
  if not found or not public.can_manage_tournament(m.tournament_id) then return false; end if;
  if auth.uid() is distinct from m.player1_id and auth.uid() is distinct from m.player2_id then return true; end if;
  if not public.is_admin() then return false; end if;
  return not exists (
    select 1 from profiles p
    where p.is_active and p.id <> m.player1_id and p.id is distinct from m.player2_id
      and (p.role = 'admin'
           or (p.role = 'organizer' and exists (
                 select 1 from tournament_staff s where s.tournament_id = m.tournament_id and s.user_id = p.id))));
end $$;

create or replace function public.require_match_decider(m matches)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_tournament(m.tournament_id) then
    raise exception 'Solo los organizadores de este torneo pueden hacer esto';
  end if;
  if not public.can_decide_match(m.id) then
    raise exception 'No puedes decidir una partida en la que juegas: la confirma tu rival, otro organizador del torneo o un admin';
  end if;
end $$;

-- ───────────────────────── Funciones de torneo ─────────────────────────
-- Las mismas de antes; cambia solo quién puede (can_manage_tournament en vez de
-- require_admin) y cada acción queda en el historial del torneo.
create or replace function public.admin_add_registration(p_tournament uuid, p_player uuid)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  taken int;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('published', 'registration_closed') then
    raise exception 'Solo se pueden inscribir jugadores antes de empezar';
  end if;
  if not exists (select 1 from profiles where id = p_player and is_active) then
    raise exception 'Ese jugador no existe o tiene la cuenta desactivada';
  end if;
  select count(*) into taken from registrations where tournament_id = p_tournament and status = 'confirmed';
  if taken >= t.capacity then raise exception 'El torneo está lleno (cupo de %)', t.capacity; end if;
  insert into registrations (tournament_id, player_id, status) values (p_tournament, p_player, 'confirmed')
    on conflict (tournament_id, player_id) do update set status = 'confirmed';
  perform public.log_action('tournament', p_tournament, 'registration.added', jsonb_build_object('player', p_player));
end $function$;

create or replace function public.admin_remove_registration(p_tournament uuid, p_player uuid)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  was registration_status;
  next_player uuid;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('published', 'registration_closed') then
    raise exception 'Solo se pueden quitar jugadores antes de empezar';
  end if;
  delete from registrations where tournament_id = p_tournament and player_id = p_player returning status into was;
  perform public.log_action('tournament', p_tournament, 'registration.removed', jsonb_build_object('player', p_player, 'was', was));
  if was = 'confirmed' then
    select player_id into next_player from registrations
      where tournament_id = p_tournament and status = 'waitlist' order by created_at limit 1;
    if next_player is not null then
      update registrations set status = 'confirmed' where tournament_id = p_tournament and player_id = next_player;
    end if;
  end if;
end $function$;

create or replace function public.admin_set_result(p_match uuid, p_player1_games integer, p_player2_games integer)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m matches;
  phase round_phase;
  bo smallint;
  t_status tournament_status;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  perform public.require_match_decider(m);
  if m.player2_id is null then raise exception 'Un bye no tiene resultado que confirmar'; end if;
  if m.status = 'confirmed' then
    raise exception 'La partida ya está confirmada. Para corregirla hará falta recalcular el Elo (próximamente).';
  end if;

  select r.phase, t.best_of, t.status into phase, bo, t_status
    from rounds r join tournaments t on t.id = r.tournament_id where r.id = m.round_id;
  if t_status not in ('swiss', 'top_cut') then raise exception 'El torneo no está en curso'; end if;
  if p_player1_games = p_player2_games then
    raise exception 'No hay empates: la partida tiene que tener un ganador';
  end if;
  if least(p_player1_games, p_player2_games) < 0 or greatest(p_player1_games, p_player2_games) <> (bo + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', bo;
  end if;

  update matches set
    player1_games = p_player1_games,
    player2_games = p_player2_games,
    status = 'confirmed',
    reported_by = coalesce(reported_by, auth.uid()),
    reported_at = coalesce(reported_at, now()),
    confirmed_at = now()
  where id = p_match;

  perform public.apply_elo(p_match);
  perform public.log_action('tournament', m.tournament_id, 'match.decided', jsonb_build_object('match', p_match, 'from_status', m.status, 'reported', case when m.player1_games is null then null else jsonb_build_array(m.player1_games, m.player2_games) end, 'result', jsonb_build_array(p_player1_games, p_player2_games)));
end $function$;

create or replace function public.cancel_tournament(p_tournament uuid)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t tournaments;
begin
  perform public.require_tournament_owner(p_tournament);
  update tournaments set status = 'cancelled'
    where id = p_tournament and status in ('draft', 'published', 'registration_closed')
    returning * into t;
  if not found then raise exception 'Solo se puede cancelar un torneo que no ha empezado'; end if;
  perform public.log_action('tournament', p_tournament, 'tournament.cancelled', '{}'::jsonb);

  insert into notifications (user_id, kind, tournament_id, title, body)
  select r.player_id, 'tournament_cancelled', t.id, 'Torneo cancelado',
         format('«%s» se ha cancelado. Tu puesto queda liberado y no hace falta que vayas.', t.name)
  from registrations r
  where r.tournament_id = t.id and r.status in ('confirmed', 'waitlist');
end $function$;

create or replace function public.close_registration(p_tournament uuid, p_rounds integer, p_top integer)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare players int;
begin
  perform public.require_tournament_manager(p_tournament);
  select count(*) into players from registrations where tournament_id = p_tournament and status = 'confirmed';
  if players < 4 then raise exception 'Se necesitan al menos 4 inscritos para cerrar (hay %)', players; end if;
  if p_top > players then raise exception 'El top (%) no puede ser mayor que los inscritos (%)', p_top, players; end if;
  update tournaments set status = 'registration_closed', swiss_rounds = p_rounds, top_cut = p_top
    where id = p_tournament and status = 'published';
  if not found then raise exception 'Solo se pueden cerrar las inscripciones de un torneo publicado'; end if;
  perform public.log_action('tournament', p_tournament, 'registration.closed', jsonb_build_object('players', players, 'rounds', p_rounds, 'top', p_top));
end $function$;

create or replace function public.close_swiss(p_tournament uuid, p_ranking jsonb, p_pairings jsonb)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  pending int;
  players int;
  rid uuid;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status <> 'swiss' then raise exception 'El torneo no está en la fase suiza'; end if;
  if t.current_round < t.swiss_rounds then
    raise exception 'Faltan rondas suizas por jugar (van % de %)', t.current_round, t.swiss_rounds;
  end if;
  select count(*) into pending from matches m join rounds r on r.id = m.round_id
    where r.tournament_id = p_tournament and m.status <> 'confirmed';
  if pending > 0 then raise exception 'Faltan % partidas por confirmar', pending; end if;

  update registrations g set swiss_position = x.ord
    from jsonb_array_elements_text(p_ranking) with ordinality as x(pid, ord)
    where g.tournament_id = p_tournament and g.player_id = x.pid::uuid;
  if exists (select 1 from registrations where tournament_id = p_tournament
               and status in ('confirmed', 'dropped', 'disqualified') and swiss_position is null) then
    raise exception 'La clasificación no incluye a todos los inscritos';
  end if;

  perform public.log_action('tournament', p_tournament, 'swiss.closed', jsonb_build_object('top', coalesce(t.top_cut, 0)));
  if coalesce(t.top_cut, 0) = 0 then
    perform public.finish_tournament(p_tournament);
    return;
  end if;

  if jsonb_array_length(p_pairings) <> t.top_cut / 2 then
    raise exception 'El top % necesita % partidas', t.top_cut, t.top_cut / 2;
  end if;
  select count(distinct s.x) into players from (
    select (e ->> 'p1')::uuid as x from jsonb_array_elements(p_pairings) e
    union all
    select (e ->> 'p2')::uuid from jsonb_array_elements(p_pairings) e
  ) s join registrations g on g.player_id = s.x and g.tournament_id = p_tournament and g.status = 'confirmed';
  if players <> t.top_cut then
    raise exception 'El top % necesita % jugadores activos distintos', t.top_cut, t.top_cut;
  end if;

  insert into rounds (tournament_id, number, phase) values (p_tournament, t.current_round + 1, 'top') returning id into rid;
  insert into matches (round_id, tournament_id, table_number, player1_id, player2_id)
  select rid, p_tournament, (e ->> 'table')::int, (e ->> 'p1')::uuid, (e ->> 'p2')::uuid
  from jsonb_array_elements(p_pairings) e;
  update tournaments set status = 'top_cut', current_round = t.current_round + 1 where id = p_tournament;
end $function$;

create or replace function public.correct_result(p_match uuid, p_player1_games integer, p_player2_games integer)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m matches;
  phase round_phase;
  rnum int;
  t tournaments;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  perform public.require_match_decider(m);
  if m.status <> 'confirmed' or m.player2_id is null then raise exception 'Solo se corrigen partidas confirmadas'; end if;
  if m.walkover then raise exception 'Una victoria por abandono no se corrige'; end if;

  select r.phase, r.number into phase, rnum from rounds r where r.id = m.round_id;
  select * into t from tournaments where id = m.tournament_id for update;
  if t.status not in ('swiss', 'top_cut') then raise exception 'Solo se corrigen resultados de torneos en curso'; end if;
  if phase = 'top' and rnum <> t.current_round then
    raise exception 'En el top solo se corrige la fase en curso: la siguiente ya se emparejó con este ganador';
  end if;
  if p_player1_games = p_player2_games then
    raise exception 'No hay empates: la partida tiene que tener un ganador';
  end if;
  if least(p_player1_games, p_player2_games) < 0 or greatest(p_player1_games, p_player2_games) <> (t.best_of + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', t.best_of;
  end if;
  if p_player1_games = m.player1_games and p_player2_games = m.player2_games then
    raise exception 'Ese ya es el resultado de la partida';
  end if;

  update matches set player1_games = p_player1_games, player2_games = p_player2_games where id = p_match;
  perform public.recalc_elo();
  perform public.log_action('tournament', m.tournament_id, 'match.corrected', jsonb_build_object('match', p_match, 'round', rnum, 'phase', phase, 'from', jsonb_build_array(m.player1_games, m.player2_games), 'to', jsonb_build_array(p_player1_games, p_player2_games)));
end $function$;

create or replace function public.create_round(p_tournament uuid, p_number integer, p_pairings jsonb)
 returns uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  rid uuid;
  pending int;
  expected uuid[];
  given uuid[];
  win smallint;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;

  if p_number = 1 then
    if t.status <> 'registration_closed' then
      raise exception 'Para empezar, las inscripciones deben estar cerradas y el torneo sin empezar';
    end if;
    if t.swiss_rounds is null then raise exception 'Define el número de rondas antes de empezar'; end if;
  else
    if t.status <> 'swiss' then raise exception 'El torneo no está en la fase suiza'; end if;
    if p_number <> t.current_round + 1 then
      raise exception 'Ahora solo se puede generar la ronda %', t.current_round + 1;
    end if;
    if p_number > t.swiss_rounds then
      raise exception 'La fase suiza ya tiene sus % rondas', t.swiss_rounds;
    end if;
    select count(*) into pending
      from matches m join rounds r on r.id = m.round_id
      where r.tournament_id = p_tournament and r.number = t.current_round and m.status <> 'confirmed';
    if pending > 0 then
      raise exception 'Faltan % partidas por confirmar en la ronda %', pending, t.current_round;
    end if;
  end if;

  -- Cada jugador inscrito aparece exactamente una vez.
  select array_agg(player_id order by player_id) into expected
    from registrations where tournament_id = p_tournament and status = 'confirmed';
  if coalesce(array_length(expected, 1), 0) < 4 then raise exception 'Se necesitan al menos 4 jugadores'; end if;
  select array_agg(x order by x) into given from (
    select (e ->> 'p1')::uuid as x from jsonb_array_elements(p_pairings) e
    union all
    select (e ->> 'p2')::uuid from jsonb_array_elements(p_pairings) e where e ->> 'p2' is not null
  ) s;
  if given is distinct from expected then
    raise exception 'Los emparejamientos deben incluir una vez a cada jugador inscrito';
  end if;
  if (select count(*) from jsonb_array_elements(p_pairings) e where e ->> 'p2' is null) > 1 then
    raise exception 'Solo puede haber un bye por ronda';
  end if;

  win := (t.best_of + 1) / 2; -- un bye cuenta como 2-0 en Bo3 y 1-0 en Bo1
  insert into rounds (tournament_id, number, phase) values (p_tournament, p_number, 'swiss') returning id into rid;
  insert into matches (round_id, tournament_id, table_number, player1_id, player2_id,
                       player1_games, player2_games, status, confirmed_at)
  select rid, p_tournament, (e ->> 'table')::int, (e ->> 'p1')::uuid, (e ->> 'p2')::uuid,
         case when e ->> 'p2' is null then win end,
         case when e ->> 'p2' is null then 0 end,
         case when e ->> 'p2' is null then 'confirmed'::match_status else 'pending'::match_status end,
         case when e ->> 'p2' is null then now() end
  from jsonb_array_elements(p_pairings) e;

  update tournaments set current_round = p_number, status = 'swiss' where id = p_tournament;
  perform public.log_action('tournament', p_tournament, 'round.created', jsonb_build_object('round', p_number));
  return rid;
end $function$;

create or replace function public.drop_player(p_tournament uuid, p_player uuid, p_disqualify boolean)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  win smallint;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('swiss', 'top_cut') then
    raise exception 'Solo se puede retirar a un jugador con el torneo en curso (antes, quítalo de los inscritos)';
  end if;
  update registrations set status = case when p_disqualify then 'disqualified'::registration_status else 'dropped' end
    where tournament_id = p_tournament and player_id = p_player and status = 'confirmed';
  if not found then raise exception 'Ese jugador no está activo en el torneo'; end if;

  perform public.log_action('tournament', p_tournament, 'player.dropped', jsonb_build_object('player', p_player, 'disqualified', p_disqualify));
  win := (t.best_of + 1) / 2;
  update matches m set
    player1_games = case when m.player1_id = p_player then 0 else win end,
    player2_games = case when m.player2_id = p_player then 0 else win end,
    status = 'confirmed', walkover = true,
    reported_at = coalesce(m.reported_at, now()), confirmed_at = now()
  from rounds r
  where r.id = m.round_id and r.tournament_id = p_tournament and r.number = t.current_round
    and m.status <> 'confirmed' and m.player2_id is not null and p_player in (m.player1_id, m.player2_id);
end $function$;

create or replace function public.reopen_registration(p_tournament uuid)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.require_tournament_manager(p_tournament);
  update tournaments set status = 'published' where id = p_tournament and status = 'registration_closed';
  if not found then raise exception 'Solo se pueden reabrir las inscripciones antes de empezar'; end if;
  perform public.log_action('tournament', p_tournament, 'registration.reopened', '{}'::jsonb);
end $function$;

create or replace function public.repair_round(p_tournament uuid, p_pairings jsonb)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t tournaments;
  rid uuid;
  played int;
  expected uuid[];
  given uuid[];
  win smallint;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status <> 'swiss' then
    raise exception 'Solo se pueden rehacer los emparejamientos de una ronda suiza en curso';
  end if;
  select id into rid from rounds where tournament_id = p_tournament and number = t.current_round;
  select count(*) into played from matches
    where round_id = rid and player2_id is not null and not walkover and status <> 'pending';
  if played > 0 then
    raise exception 'La ronda % ya tiene resultados (%): solo se puede rehacer sin resultados', t.current_round, played;
  end if;

  select array_agg(player_id order by player_id) into expected
    from registrations where tournament_id = p_tournament and status = 'confirmed';
  if coalesce(array_length(expected, 1), 0) < 2 then raise exception 'No quedan jugadores suficientes para emparejar'; end if;
  select array_agg(x order by x) into given from (
    select (e ->> 'p1')::uuid as x from jsonb_array_elements(p_pairings) e
    union all
    select (e ->> 'p2')::uuid from jsonb_array_elements(p_pairings) e where e ->> 'p2' is not null
  ) s;
  if given is distinct from expected then
    raise exception 'Los emparejamientos deben incluir una vez a cada jugador activo';
  end if;
  if (select count(*) from jsonb_array_elements(p_pairings) e where e ->> 'p2' is null) > 1 then
    raise exception 'Solo puede haber un bye por ronda';
  end if;

  perform public.log_action('tournament', p_tournament, 'round.repaired', jsonb_build_object('round', t.current_round));
  delete from matches where round_id = rid;
  win := (t.best_of + 1) / 2;
  insert into matches (round_id, tournament_id, table_number, player1_id, player2_id,
                       player1_games, player2_games, status, confirmed_at)
  select rid, p_tournament, (e ->> 'table')::int, (e ->> 'p1')::uuid, (e ->> 'p2')::uuid,
         case when e ->> 'p2' is null then win end,
         case when e ->> 'p2' is null then 0 end,
         case when e ->> 'p2' is null then 'confirmed'::match_status else 'pending'::match_status end,
         case when e ->> 'p2' is null then now() end
  from jsonb_array_elements(p_pairings) e;
end $function$;

create or replace function public.set_structure(p_tournament uuid, p_rounds integer, p_top integer)
 returns void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare players int;
begin
  perform public.require_tournament_manager(p_tournament);
  select count(*) into players from registrations where tournament_id = p_tournament and status = 'confirmed';
  if p_top > players then raise exception 'El top (%) no puede ser mayor que los inscritos (%)', p_top, players; end if;
  update tournaments set swiss_rounds = p_rounds, top_cut = p_top
    where id = p_tournament and status = 'registration_closed';
  if not found then raise exception 'La estructura solo se puede cambiar con las inscripciones cerradas y antes de empezar'; end if;
  perform public.log_action('tournament', p_tournament, 'structure.changed', jsonb_build_object('rounds', p_rounds, 'top', p_top));
end $function$;


-- Confirma el rival de quien reportó. Quien gestiona el torneo también puede validar
-- lo reportado, salvo en una partida en la que juega (RF-61).
create or replace function public.confirm_result(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  as_rival boolean;
begin
  perform public.require_active();
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.status <> 'reported' then raise exception 'No hay resultado pendiente de confirmar'; end if;
  as_rival := auth.uid() in (m.player1_id, m.player2_id) and auth.uid() <> m.reported_by;
  if not as_rival then
    if not public.can_manage_tournament(m.tournament_id) then
      raise exception 'Solo tu rival puede confirmar este resultado';
    end if;
    perform public.require_match_decider(m);
  end if;
  update matches set status = 'confirmed', confirmed_at = now() where id = p_match;
  perform public.apply_elo(p_match);
  if not as_rival then
    perform public.log_action('tournament', m.tournament_id, 'match.validated',
      jsonb_build_object('match', p_match, 'result', jsonb_build_array(m.player1_games, m.player2_games)));
  end if;
end $$;

-- ───────────────────────── Crear, publicar y editar torneos ─────────────────────────
-- Comprueba los límites de los organizadores (RF-70). Los admins no tienen límites.
create or replace function public.check_organizer_limits(p_capacity int, p_new boolean)
returns void language plpgsql stable security definer set search_path = public as $$
declare
  s app_settings;
  open_count int;
begin
  if public.is_admin() then return; end if;
  select * into s from app_settings;
  if p_capacity > s.organizer_max_capacity then
    raise exception 'Como organizador, el cupo máximo es de % jugadores', s.organizer_max_capacity;
  end if;
  if p_new then
    select count(*) into open_count from tournament_staff st join tournaments t on t.id = st.tournament_id
      where st.user_id = auth.uid() and st.kind = 'owner' and t.status not in ('finished', 'cancelled');
    if open_count >= s.organizer_max_open then
      raise exception 'Has llegado al máximo de torneos sin terminar para un organizador (%)', s.organizer_max_open;
    end if;
  end if;
end $$;

create or replace function public.check_tournament_fields(
  p_name text, p_starts_at timestamptz, p_game_format text, p_best_of int, p_capacity int, p_deadline timestamptz)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if char_length(coalesce(trim(p_name), '')) < 3 or char_length(p_name) > 80 then
    raise exception 'El nombre debe tener entre 3 y 80 caracteres';
  end if;
  if p_starts_at is null or p_deadline is null then raise exception 'Indica la fecha del torneo y el cierre de inscripciones'; end if;
  if p_deadline > p_starts_at then raise exception 'Las inscripciones deben cerrar antes de que empiece el torneo'; end if;
  if p_best_of not in (1, 3) then raise exception 'El formato de partida es Bo1 o Bo3'; end if;
  if p_capacity not between 4 and 64 then raise exception 'El cupo va de 4 a 64 jugadores'; end if;
  if coalesce(trim(p_game_format), '') = '' then raise exception 'Elige un formato de juego'; end if;
end $$;

-- Crea un torneo (RF-66). Quien lo crea queda como dueño.
create or replace function public.create_tournament(
  p_name text, p_starts_at timestamptz, p_location text, p_game_format text, p_best_of int,
  p_capacity int, p_deadline timestamptz, p_description text, p_publish boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  perform public.require_active();
  if not public.is_organizer() then raise exception 'Solo los organizadores y los admins pueden crear torneos'; end if;
  perform public.check_tournament_fields(p_name, p_starts_at, p_game_format, p_best_of, p_capacity, p_deadline);
  if not exists (select 1 from app_settings where p_game_format = any (game_formats)) then
    raise exception 'Ese formato de juego no está en la configuración';
  end if;
  perform public.check_organizer_limits(p_capacity, true);

  insert into tournaments (name, starts_at, location, game_format, best_of, capacity, registration_deadline,
                           description, status, created_by)
  values (trim(p_name), p_starts_at, nullif(trim(p_location), ''), p_game_format, p_best_of, p_capacity, p_deadline,
          nullif(trim(p_description), ''), case when p_publish then 'published' else 'draft' end::tournament_status, auth.uid())
  returning id into tid;
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (tid, auth.uid(), 'owner', auth.uid());
  perform public.log_action('tournament', tid, 'tournament.created',
    jsonb_build_object('name', trim(p_name), 'published', p_publish));
  return tid;
end $$;

create or replace function public.publish_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_tournament_manager(p_tournament);
  update tournaments set status = 'published' where id = p_tournament and status = 'draft';
  if not found then raise exception 'Solo se puede publicar un borrador'; end if;
  perform public.log_action('tournament', p_tournament, 'tournament.published', '{}'::jsonb);
end $$;

-- Edita los datos de un torneo que aún no ha empezado (RF-11). Guarda qué cambió.
create or replace function public.update_tournament(
  p_tournament uuid, p_name text, p_starts_at timestamptz, p_location text, p_game_format text, p_best_of int,
  p_capacity int, p_deadline timestamptz, p_description text)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  n tournaments;
  changes jsonb := '{}';
  k text;
begin
  perform public.require_tournament_manager(p_tournament);
  perform public.check_tournament_fields(p_name, p_starts_at, p_game_format, p_best_of, p_capacity, p_deadline);
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('draft', 'published', 'registration_closed') then
    raise exception 'Solo se puede editar un torneo que no ha empezado';
  end if;
  if p_capacity > t.capacity then perform public.check_organizer_limits(p_capacity, false); end if;
  if p_capacity < (select count(*) from registrations where tournament_id = p_tournament and status = 'confirmed') then
    raise exception 'El cupo no puede ser menor que los inscritos';
  end if;

  update tournaments set name = trim(p_name), starts_at = p_starts_at, location = nullif(trim(p_location), ''),
    game_format = p_game_format, best_of = p_best_of, capacity = p_capacity, registration_deadline = p_deadline,
    description = nullif(trim(p_description), '')
  where id = p_tournament returning * into n;

  foreach k in array array['name', 'starts_at', 'location', 'game_format', 'best_of', 'capacity', 'registration_deadline', 'description'] loop
    if to_jsonb(t) -> k is distinct from to_jsonb(n) -> k then
      changes := changes || jsonb_build_object(k, jsonb_build_array(to_jsonb(t) -> k, to_jsonb(n) -> k));
    end if;
  end loop;
  if changes <> '{}' then perform public.log_action('tournament', p_tournament, 'tournament.updated', changes); end if;
end $$;

-- ───────────────────────── Co-organizadores y traspaso ─────────────────────────
-- El dueño (o un admin) añade co-organizadores entre quienes tienen el rol (RF-68).
create or replace function public.add_tournament_co(p_tournament uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_tournament_owner(p_tournament);
  if not exists (select 1 from profiles where id = p_user and is_active and role in ('organizer', 'admin')) then
    raise exception 'Solo se puede añadir a alguien con rol de organizador o admin';
  end if;
  if exists (select 1 from tournament_staff where tournament_id = p_tournament and user_id = p_user) then
    raise exception 'Ya organiza este torneo';
  end if;
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (p_tournament, p_user, 'co', auth.uid());
  perform public.log_action('tournament', p_tournament, 'staff.added', jsonb_build_object('user', p_user));
end $$;

create or replace function public.remove_tournament_co(p_tournament uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_tournament_owner(p_tournament);
  delete from tournament_staff where tournament_id = p_tournament and user_id = p_user and kind = 'co';
  if not found then raise exception 'No es co-organizador de este torneo'; end if;
  perform public.log_action('tournament', p_tournament, 'staff.removed', jsonb_build_object('user', p_user));
end $$;

-- Un admin pasa la propiedad a otro organizador (RF-62, RF-74). El dueño anterior queda
-- como co-organizador; si ya no tiene el rol, eso no le da permisos.
create or replace function public.transfer_tournament(p_tournament uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old_owner uuid;
begin
  perform public.require_admin();
  if not exists (select 1 from tournaments where id = p_tournament) then raise exception 'Torneo no encontrado'; end if;
  if not exists (select 1 from profiles where id = p_user and is_active and role in ('organizer', 'admin')) then
    raise exception 'El nuevo dueño debe tener rol de organizador o admin y la cuenta activa';
  end if;
  select user_id into old_owner from tournament_staff where tournament_id = p_tournament and kind = 'owner';
  if old_owner = p_user then raise exception 'Ya es el dueño de este torneo'; end if;
  update tournament_staff set kind = 'co' where tournament_id = p_tournament and kind = 'owner';
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (p_tournament, p_user, 'owner', auth.uid())
    on conflict (tournament_id, user_id) do update set kind = 'owner', added_by = excluded.added_by;
  perform public.log_action('platform', p_tournament, 'tournament.transferred',
    jsonb_build_object('from', old_owner, 'to', p_user));
end $$;

-- ───────────────────────── Usuarios (RF-59, RF-73) ─────────────────────────
-- Rol y estado solo cambian por estas RPC: el trigger impide tocarlos directamente,
-- también a un admin, para que todo cambio quede en la bitácora.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.role := old.role;
    new.is_active := old.is_active;
    new.elo := old.elo;
    new.peak_elo := old.peak_elo;
    new.matches_played := old.matches_played;
  end if;
  return new;
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role user_role)
returns void language plpgsql security definer set search_path = public as $$
declare old_role user_role;
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'No puedes cambiar tu propio rol'; end if;
  select role into old_role from profiles where id = p_user for update;
  if not found then raise exception 'Usuario no encontrado'; end if;
  if old_role = p_role then return; end if;
  if old_role = 'admin' and not exists (
       select 1 from profiles where role = 'admin' and is_active and id <> p_user) then
    raise exception 'Tiene que quedar al menos un admin activo';
  end if;
  update profiles set role = p_role where id = p_user;
  perform public.log_action('platform', null, 'user.role',
    jsonb_build_object('user', p_user, 'from', old_role, 'to', p_role));
end $$;

create or replace function public.admin_set_active(p_user uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
declare was boolean; r user_role;
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'No puedes desactivar tu propia cuenta'; end if;
  select is_active, role into was, r from profiles where id = p_user for update;
  if not found then raise exception 'Usuario no encontrado'; end if;
  if was = p_active then return; end if;
  if not p_active and r = 'admin' and not exists (
       select 1 from profiles where role = 'admin' and is_active and id <> p_user) then
    raise exception 'Tiene que quedar al menos un admin activo';
  end if;
  update profiles set is_active = p_active where id = p_user;
  perform public.log_action('platform', null, case when p_active then 'user.reactivated' else 'user.deactivated' end,
    jsonb_build_object('user', p_user));
end $$;

-- Datos de cuenta que viven en auth.users: email, método de acceso, alta y último acceso.
create or replace function public.admin_user_accounts()
returns table (id uuid, email text, providers text[], created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query
    select u.id, u.email::text,
      coalesce(array(select jsonb_array_elements_text(u.raw_app_meta_data -> 'providers')),
               array[u.raw_app_meta_data ->> 'provider']),
      u.created_at, u.last_sign_in_at
    from auth.users u;
end $$;

-- ───────────────────────── Configuración y temporadas (RF-75, RF-76) ─────────────────────────
create or replace function public.admin_update_settings(p_settings jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  before_ jsonb;
  after_ jsonb;
  changes jsonb := '{}';
  k text;
begin
  perform public.require_admin();
  select to_jsonb(s) into before_ from app_settings s where id = 1;
  update app_settings set
    elo_initial = coalesce((p_settings ->> 'elo_initial')::int, elo_initial),
    k_base = coalesce((p_settings ->> 'k_base')::int, k_base),
    k_provisional = coalesce((p_settings ->> 'k_provisional')::int, k_provisional),
    provisional_games = coalesce((p_settings ->> 'provisional_games')::int, provisional_games),
    ranking_min_matches = coalesce((p_settings ->> 'ranking_min_matches')::int, ranking_min_matches),
    confirm_timeout_minutes = coalesce((p_settings ->> 'confirm_timeout_minutes')::int, confirm_timeout_minutes),
    organizer_max_open = coalesce((p_settings ->> 'organizer_max_open')::int, organizer_max_open),
    organizer_max_capacity = coalesce((p_settings ->> 'organizer_max_capacity')::int, organizer_max_capacity),
    duel_weekly_cap = coalesce((p_settings ->> 'duel_weekly_cap')::int, duel_weekly_cap),
    challenge_ttl_hours = coalesce((p_settings ->> 'challenge_ttl_hours')::int, challenge_ttl_hours),
    max_pending_challenges = coalesce((p_settings ->> 'max_pending_challenges')::int, max_pending_challenges),
    game_formats = case when p_settings ? 'game_formats'
                        then array(select jsonb_array_elements_text(p_settings -> 'game_formats'))
                        else game_formats end,
    format_table = coalesce(p_settings -> 'format_table', format_table)
  where id = 1;
  select to_jsonb(s) into after_ from app_settings s where id = 1;
  for k in select jsonb_object_keys(after_) loop
    if before_ -> k is distinct from after_ -> k then
      changes := changes || jsonb_build_object(k, jsonb_build_array(before_ -> k, after_ -> k));
    end if;
  end loop;
  if changes <> '{}' then perform public.log_action('platform', null, 'settings.updated', changes); end if;
end $$;

create or replace function public.admin_save_season(p_id uuid, p_name text, p_starts date, p_ends date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  old_ seasons;
  sid uuid;
begin
  perform public.require_admin();
  if coalesce(trim(p_name), '') = '' then raise exception 'Ponle un nombre a la temporada'; end if;
  if p_starts is null or p_ends is null then raise exception 'Indica la fecha de inicio y la de fin'; end if;
  if p_ends < p_starts then raise exception 'La fecha de fin no puede ser anterior a la de inicio'; end if;
  if p_id is null then
    insert into seasons (name, starts_on, ends_on) values (trim(p_name), p_starts, p_ends) returning id into sid;
    perform public.log_action('platform', null, 'season.created',
      jsonb_build_object('season', sid, 'name', trim(p_name), 'starts_on', p_starts, 'ends_on', p_ends));
  else
    select * into old_ from seasons where id = p_id for update;
    if not found then raise exception 'Temporada no encontrada'; end if;
    update seasons set name = trim(p_name), starts_on = p_starts, ends_on = p_ends where id = p_id;
    sid := p_id;
    perform public.log_action('platform', null, 'season.updated', jsonb_build_object('season', sid,
      'from', jsonb_build_object('name', old_.name, 'starts_on', old_.starts_on, 'ends_on', old_.ends_on),
      'to', jsonb_build_object('name', trim(p_name), 'starts_on', p_starts, 'ends_on', p_ends)));
  end if;
  return sid;
end $$;

create or replace function public.admin_delete_season(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s seasons;
begin
  perform public.require_admin();
  delete from seasons where id = p_id returning * into s;
  if not found then raise exception 'Temporada no encontrada'; end if;
  perform public.log_action('platform', null, 'season.deleted',
    jsonb_build_object('season', s.id, 'name', s.name, 'starts_on', s.starts_on, 'ends_on', s.ends_on));
end $$;

-- ───────────────────────── Elo (RF-77) ─────────────────────────
create or replace function public.admin_recalc_elo()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  perform public.recalc_elo();
  perform public.log_action('platform', null, 'elo.recalculated', '{}'::jsonb);
end $$;

-- Perfiles cuyo Elo o número de partidas no cuadra con su historial: el Elo debe ser el
-- primer elo_before más la suma de los delta, y las partidas, las filas del historial.
-- Sin historial, el Elo debe ser el inicial y las partidas, cero.
create or replace function public.admin_elo_check()
returns table (player_id uuid, alias text, elo int, expected_elo int, matches_played int, expected_matches int)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return query
    with h as (
      select e.player_id,
             (array_agg(e.elo_before order by e.created_at, e.id))[1] + sum(e.delta) as expected,
             count(*)::int as n
      from elo_history e group by e.player_id
    )
    select p.id, p.alias, p.elo,
           coalesce(h.expected, (select s.elo_initial from app_settings s))::int,
           p.matches_played, coalesce(h.n, 0)
    from profiles p left join h on h.player_id = p.id
    where p.elo <> coalesce(h.expected, (select s.elo_initial from app_settings s))
       or p.matches_played <> coalesce(h.n, 0)
    order by p.alias;
end $$;

-- ───────────────────────── Permisos de ejecución ─────────────────────────
-- Internas: solo desde otras funciones de servidor.
revoke execute on function public.require_tournament_manager(uuid) from public, anon, authenticated;
revoke execute on function public.require_tournament_owner(uuid) from public, anon, authenticated;
revoke execute on function public.require_match_decider(matches) from public, anon, authenticated;
revoke execute on function public.log_action(text, uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.check_organizer_limits(int, boolean) from public, anon, authenticated;
revoke execute on function public.check_tournament_fields(text, timestamptz, text, int, int, timestamptz) from public, anon, authenticated;
revoke execute on function public.audit_log_immutable() from public, anon, authenticated;
revoke execute on function public.protect_profile_fields() from public, anon, authenticated;

-- RPC que llama la interfaz.
do $$
declare f text;
begin
  foreach f in array array[
    'public.is_organizer()', 'public.can_manage_tournament(uuid)', 'public.is_tournament_owner(uuid)',
    'public.can_decide_match(uuid)', 'public.confirm_result(uuid)',
    'public.create_tournament(text, timestamptz, text, text, int, int, timestamptz, text, boolean)',
    'public.publish_tournament(uuid)',
    'public.update_tournament(uuid, text, timestamptz, text, text, int, int, timestamptz, text)',
    'public.add_tournament_co(uuid, uuid)', 'public.remove_tournament_co(uuid, uuid)', 'public.transfer_tournament(uuid, uuid)',
    'public.admin_set_role(uuid, user_role)', 'public.admin_set_active(uuid, boolean)', 'public.admin_user_accounts()',
    'public.admin_update_settings(jsonb)', 'public.admin_save_season(uuid, text, date, date)', 'public.admin_delete_season(uuid)',
    'public.admin_recalc_elo()', 'public.admin_elo_check()',
    'public.admin_add_registration(uuid, uuid)', 'public.admin_remove_registration(uuid, uuid)',
    'public.admin_set_result(uuid, integer, integer)', 'public.cancel_tournament(uuid)',
    'public.close_registration(uuid, integer, integer)', 'public.close_swiss(uuid, jsonb, jsonb)',
    'public.correct_result(uuid, integer, integer)', 'public.create_round(uuid, integer, jsonb)',
    'public.drop_player(uuid, uuid, boolean)', 'public.reopen_registration(uuid)',
    'public.repair_round(uuid, jsonb)', 'public.set_structure(uuid, integer, integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
