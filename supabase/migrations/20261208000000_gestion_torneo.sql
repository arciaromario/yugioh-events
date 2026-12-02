-- Gestión de torneos al 100 % (RF-12, RF-18):
--   1. Rehacer los emparejamientos de la ronda suiza en curso si aún no tiene resultados.
--   2. Corregir resultados de cualquier ronda suiza (los emparejamientos ya hechos no cambian).
--   3. Cerrar solas las inscripciones al pasar la fecha límite (pg_cron y al abrir la app).

-- ───────────────────────── 1. Rehacer emparejamientos ─────────────────────────
-- p_pairings igual que en create_round. Borra la ronda en curso y la vuelve a crear.
-- Los byes y las victorias por abandono no cuentan como resultado (no tienen Elo).
create or replace function public.repair_round(p_tournament uuid, p_pairings jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  rid uuid;
  played int;
  expected uuid[];
  given uuid[];
  win smallint;
begin
  perform public.require_admin();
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
end $$;

-- ───────────────────────── 2. Corregir cualquier resultado ─────────────────────────
-- Suizo: cualquier ronda mientras el torneo esté en curso. Top: solo la fase en curso,
-- porque la siguiente ya se emparejó con el ganador.
create or replace function public.correct_result(p_match uuid, p_player1_games int, p_player2_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  phase round_phase;
  rnum int;
  t tournaments;
begin
  perform public.require_admin();
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.status <> 'confirmed' or m.player2_id is null then raise exception 'Solo se corrigen partidas confirmadas'; end if;
  if m.walkover then raise exception 'Una victoria por abandono no se corrige'; end if;

  select r.phase, r.number into phase, rnum from rounds r where r.id = m.round_id;
  select * into t from tournaments where id = m.tournament_id for update;
  if t.status not in ('swiss', 'top_cut') then raise exception 'Solo se corrigen resultados de torneos en curso'; end if;
  if phase = 'top' and rnum <> t.current_round then
    raise exception 'En el top solo se corrige la fase en curso: la siguiente ya se emparejó con este ganador';
  end if;
  if p_player1_games < 0 or p_player2_games < 0 or greatest(p_player1_games, p_player2_games) > (t.best_of + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', t.best_of;
  end if;
  if phase = 'top' and p_player1_games = p_player2_games then raise exception 'En el top no hay empates'; end if;
  if p_player1_games = m.player1_games and p_player2_games = m.player2_games then
    raise exception 'Ese ya es el resultado de la partida';
  end if;

  update matches set player1_games = p_player1_games, player2_games = p_player2_games where id = p_match;
  perform public.recalc_elo();
end $$;

-- ───────────────────────── 3. Cierre automático de inscripciones ─────────────────────────
-- Misma propuesta que src/lib/domain/format.ts (RF-15). Con menos de 4 inscritos se
-- cierra igual, sin estructura: el admin decide si reabre o cancela.
create or replace function public.close_expired_registrations()
returns int language plpgsql security definer set search_path = public as $$
declare
  t record;
  n int;
  closed int := 0;
begin
  for t in
    select id from tournaments where status = 'published' and registration_deadline <= now() for update skip locked
  loop
    select count(*) into n from registrations where tournament_id = t.id and status = 'confirmed';
    update tournaments set
      status = 'registration_closed',
      swiss_rounds = case when n < 4 then null when n <= 7 then 3 when n <= 12 then 4 when n <= 24 then 5 else 6 end,
      top_cut = case when n < 4 then null when n <= 7 then 2 when n <= 12 then 4 when n <= 40 then 8 else 16 end
    where id = t.id;
    closed := closed + 1;
  end loop;
  return closed;
end $$;

-- Permisos según el endurecimiento: solo usuarios con sesión.
revoke execute on function public.repair_round(uuid, jsonb) from public, anon;
revoke execute on function public.close_expired_registrations() from public, anon;
grant execute on function public.repair_round(uuid, jsonb) to authenticated;
grant execute on function public.close_expired_registrations() to authenticated;

-- Cada 5 minutos, aunque nadie abra la app.
create extension if not exists pg_cron;
select cron.schedule('cerrar-inscripciones-vencidas', '*/5 * * * *', $$select public.close_expired_registrations()$$);
