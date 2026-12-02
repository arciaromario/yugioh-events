-- Jugar un torneo, entrega 1: inscripciones → inicio → rondas suizas.
-- El emparejamiento se calcula en TypeScript (src/lib/domain/swiss.ts, con tests);
-- la base de datos lo valida y lo guarda de forma atómica.

create or replace function public.require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el admin puede hacer esto'; end if;
end $$;

-- ───────────────────────── Transiciones de estado válidas (RF-12) ─────────────────────────
create or replace function public.guard_tournament_status()
returns trigger language plpgsql as $$
begin
  if new.status = old.status then return new; end if;
  if not (
       (old.status = 'draft'               and new.status in ('published', 'cancelled'))
    or (old.status = 'published'           and new.status in ('draft', 'registration_closed', 'cancelled'))
    or (old.status = 'registration_closed' and new.status in ('published', 'swiss', 'cancelled'))
    or (old.status = 'swiss'               and new.status in ('top_cut', 'finished'))
    or (old.status = 'top_cut'             and new.status = 'finished')
  ) then
    raise exception 'Un torneo no puede pasar de % a %', old.status, new.status;
  end if;
  return new;
end $$;

create trigger tournaments_status_guard
  before update of status on public.tournaments
  for each row execute function public.guard_tournament_status();

-- ───────────────────────── Inscripciones (RF-12, RF-13, RF-15) ─────────────────────────
create or replace function public.close_registration(p_tournament uuid, p_rounds int, p_top int)
returns void language plpgsql security definer set search_path = public as $$
declare players int;
begin
  perform public.require_admin();
  select count(*) into players from registrations where tournament_id = p_tournament and status = 'confirmed';
  if players < 4 then raise exception 'Se necesitan al menos 4 inscritos para cerrar (hay %)', players; end if;
  if p_top > players then raise exception 'El top (%) no puede ser mayor que los inscritos (%)', p_top, players; end if;
  update tournaments set status = 'registration_closed', swiss_rounds = p_rounds, top_cut = p_top
    where id = p_tournament and status = 'published';
  if not found then raise exception 'Solo se pueden cerrar las inscripciones de un torneo publicado'; end if;
end $$;

create or replace function public.reopen_registration(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update tournaments set status = 'published' where id = p_tournament and status = 'registration_closed';
  if not found then raise exception 'Solo se pueden reabrir las inscripciones antes de empezar'; end if;
end $$;

create or replace function public.set_structure(p_tournament uuid, p_rounds int, p_top int)
returns void language plpgsql security definer set search_path = public as $$
declare players int;
begin
  perform public.require_admin();
  select count(*) into players from registrations where tournament_id = p_tournament and status = 'confirmed';
  if p_top > players then raise exception 'El top (%) no puede ser mayor que los inscritos (%)', p_top, players; end if;
  update tournaments set swiss_rounds = p_rounds, top_cut = p_top
    where id = p_tournament and status = 'registration_closed';
  if not found then raise exception 'La estructura solo se puede cambiar con las inscripciones cerradas y antes de empezar'; end if;
end $$;

create or replace function public.cancel_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update tournaments set status = 'cancelled'
    where id = p_tournament and status in ('draft', 'published', 'registration_closed');
  if not found then raise exception 'Solo se puede cancelar un torneo que no ha empezado'; end if;
end $$;

create or replace function public.admin_add_registration(p_tournament uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  taken int;
begin
  perform public.require_admin();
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
end $$;

create or replace function public.admin_remove_registration(p_tournament uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  was registration_status;
  next_player uuid;
begin
  perform public.require_admin();
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('published', 'registration_closed') then
    raise exception 'Solo se pueden quitar jugadores antes de empezar';
  end if;
  delete from registrations where tournament_id = p_tournament and player_id = p_player returning status into was;
  if was = 'confirmed' then
    select player_id into next_player from registrations
      where tournament_id = p_tournament and status = 'waitlist' order by created_at limit 1;
    if next_player is not null then
      update registrations set status = 'confirmed' where tournament_id = p_tournament and player_id = next_player;
    end if;
  end if;
end $$;

-- ───────────────────────── Rondas (RF-14, RF-16, RF-31) ─────────────────────────
-- p_pairings: [{"table": 1, "p1": "<uuid>", "p2": "<uuid>" | null}]  (p2 null = bye)
create or replace function public.create_round(p_tournament uuid, p_number int, p_pairings jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  rid uuid;
  pending int;
  expected uuid[];
  given uuid[];
  win smallint;
begin
  perform public.require_admin();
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
  return rid;
end $$;
