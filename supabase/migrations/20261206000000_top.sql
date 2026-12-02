-- Jugar un torneo, entrega 2: top cut, cierre con posiciones finales, correcciones y abandonos.

alter table public.matches add column walkover boolean not null default false; -- victoria por abandono
alter table public.registrations add column swiss_position int;                -- puesto al cerrar el suizo

-- ───────────────────────── Elo: las victorias por abandono no cuentan ─────────────────────────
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
  if m.player2_id is null or m.status <> 'confirmed' or m.walkover then return; end if; -- byes y abandonos no cuentan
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
revoke execute on function public.apply_elo(uuid) from public, anon, authenticated;

-- Recalcula todo el Elo reproduciendo las partidas confirmadas en el orden en que se
-- confirmaron (RF-36). Con los mismos resultados, el Elo queda idéntico.
create or replace function public.recalc_elo()
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  delete from elo_history;
  update profiles set elo = s.elo_initial, peak_elo = s.elo_initial, matches_played = 0 from app_settings s;
  for m in
    select id, confirmed_at from matches
    where status = 'confirmed' and player2_id is not null and not walkover
    order by confirmed_at, created_at, table_number
  loop
    perform public.apply_elo(m.id);
    update elo_history set created_at = coalesce(m.confirmed_at, now()) where match_id = m.id;
  end loop;
end $$;
revoke execute on function public.recalc_elo() from public, anon, authenticated;

-- ───────────────────────── Posiciones finales y cierre (RF-20) ─────────────────────────
-- Campeón, finalista, luego los eliminados en cada ronda del top (por su puesto en el
-- suizo) y después el resto según el suizo. Sin top, las posiciones son las del suizo.
create or replace function public.finish_tournament(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare last_round int;
begin
  select max(r.number) into last_round from rounds r where r.tournament_id = p_tournament and r.phase = 'top';

  with top as (
    select m.player1_id, m.player2_id, m.player1_games, m.player2_games, r.number
    from matches m join rounds r on r.id = m.round_id
    where r.tournament_id = p_tournament and r.phase = 'top' and m.player2_id is not null and m.status = 'confirmed'
  ),
  elim as (
    -- clave 0 = campeón, 1 = finalista, 2 = semifinales, 3 = cuartos…
    select case when player1_games > player2_games then player2_id else player1_id end as player_id,
           last_round - number + 1 as k
    from top
    union all
    select case when player1_games > player2_games then player1_id else player2_id end, 0
    from top where number = last_round
  ),
  keyed as (
    select g.player_id, coalesce(e.k, 1000) as k, coalesce(g.swiss_position, 100000) as sp
    from registrations g left join elim e on e.player_id = g.player_id
    where g.tournament_id = p_tournament and g.status in ('confirmed', 'dropped', 'disqualified')
  ),
  pos as (select player_id, row_number() over (order by k, sp) as n from keyed)
  update registrations g set final_position = pos.n
    from pos where g.tournament_id = p_tournament and g.player_id = pos.player_id;

  update tournaments set status = 'finished' where id = p_tournament;
end $$;
revoke execute on function public.finish_tournament(uuid) from public, anon, authenticated;

-- ───────────────────────── Cerrar el suizo y empezar el top (RF-17) ─────────────────────────
-- p_ranking: ids de todos los inscritos en orden de clasificación del suizo (calculada en TS).
-- p_pairings: primera ronda del top por posición [{"table": 1, "p1": …, "p2": …}].
create or replace function public.close_swiss(p_tournament uuid, p_ranking jsonb, p_pairings jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  pending int;
  players int;
  rid uuid;
begin
  perform public.require_admin();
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
end $$;

-- ───────────────────────── El top avanza solo ─────────────────────────
-- Cuando se confirma toda una ronda del top: si era la final, cierra el torneo; si no,
-- empareja a los ganadores (mesa 1 contra mesa 2, mesa 3 contra mesa 4…).
create or replace function public.advance_top()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r rounds;
  t tournaments;
  total int;
  done int;
  rid uuid;
begin
  select * into r from rounds where id = new.round_id;
  if r.phase <> 'top' then return new; end if;
  select * into t from tournaments where id = r.tournament_id for update;
  if t.status <> 'top_cut' or r.number <> t.current_round then return new; end if;
  select count(*), count(*) filter (where status = 'confirmed') into total, done from matches where round_id = r.id;
  if done < total then return new; end if;

  if total = 1 then
    perform public.finish_tournament(t.id);
    return new;
  end if;

  insert into rounds (tournament_id, number, phase) values (t.id, r.number + 1, 'top') returning id into rid;
  with w as (
    select table_number,
           case when player1_games > player2_games then player1_id else player2_id end as winner
    from matches where round_id = r.id
  )
  insert into matches (round_id, tournament_id, table_number, player1_id, player2_id)
  select rid, t.id, (a.table_number + 1) / 2, a.winner, b.winner
  from w a join w b on b.table_number = a.table_number + 1
  where a.table_number % 2 = 1;
  update tournaments set current_round = r.number + 1 where id = t.id;
  return new;
end $$;

create trigger matches_advance_top
  after update of status on public.matches
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function public.advance_top();

-- ───────────────────────── Corregir un resultado confirmado (RF-18, RF-36) ─────────────────────────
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
  if t.status not in ('swiss', 'top_cut') then raise exception 'El torneo no está en curso'; end if;
  if rnum <> t.current_round then
    raise exception 'Solo se pueden corregir partidas de la ronda en curso (la %)', t.current_round;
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

-- ───────────────────────── Retirar o descalificar (RF-19) ─────────────────────────
-- Deja de emparejarse. Si tenía una partida abierta en la ronda en curso, la gana el
-- rival por abandono (sin Elo); en el top, el rival pasa de ronda.
create or replace function public.drop_player(p_tournament uuid, p_player uuid, p_disqualify boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  win smallint;
begin
  perform public.require_admin();
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('swiss', 'top_cut') then
    raise exception 'Solo se puede retirar a un jugador con el torneo en curso (antes, quítalo de los inscritos)';
  end if;
  update registrations set status = case when p_disqualify then 'disqualified'::registration_status else 'dropped' end
    where tournament_id = p_tournament and player_id = p_player and status = 'confirmed';
  if not found then raise exception 'Ese jugador no está activo en el torneo'; end if;

  win := (t.best_of + 1) / 2;
  update matches m set
    player1_games = case when m.player1_id = p_player then 0 else win end,
    player2_games = case when m.player2_id = p_player then 0 else win end,
    status = 'confirmed', walkover = true,
    reported_at = coalesce(m.reported_at, now()), confirmed_at = now()
  from rounds r
  where r.id = m.round_id and r.tournament_id = p_tournament and r.number = t.current_round
    and m.status <> 'confirmed' and m.player2_id is not null and p_player in (m.player1_id, m.player2_id);
end $$;
