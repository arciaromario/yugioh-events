-- Datos de prueba SOLO para desarrollo local (se cargan con `npm run db:reset`).
-- Todos los usuarios tienen la contraseña: duelo1234

do $$
declare
  players text[][] := array[
    ['00000000-0000-0000-0000-000000000001', 'admin@local.test',  'Kaiba'],
    ['00000000-0000-0000-0000-000000000002', 'yugi@local.test',   'Yugi'],
    ['00000000-0000-0000-0000-000000000003', 'joey@local.test',   'Joey'],
    ['00000000-0000-0000-0000-000000000004', 'mai@local.test',    'Mai'],
    ['00000000-0000-0000-0000-000000000005', 'bakura@local.test', 'Bakura'],
    ['00000000-0000-0000-0000-000000000006', 'tea@local.test',    'Tea'],
    ['00000000-0000-0000-0000-000000000007', 'tristan@local.test','Tristan'],
    ['00000000-0000-0000-0000-000000000008', 'duke@local.test',   'Duke']
  ];
  p text[];
begin
  foreach p slice 1 in array players loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', p[1]::uuid, 'authenticated', 'authenticated', p[2],
      extensions.crypt('duelo1234', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('alias', p[3]), now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
    values (gen_random_uuid(), p[1]::uuid, p[1], jsonb_build_object('sub', p[1], 'email', p[2]), 'email', now(), now(), now());
  end loop;
end $$;

-- Kaiba es el admin.
update public.profiles set role = 'admin' where alias = 'Kaiba';

-- Un torneo publicado con 7 de 12 puestos reservados, para probar la reserva y la lista de espera.
insert into public.tournaments (id, name, starts_at, location, game_format, best_of, capacity, registration_deadline, description, status, created_by)
values (
  '10000000-0000-0000-0000-000000000001', 'Torneo de prueba', now() + interval '7 days', 'Casa de Yugi',
  'Avanzado (TCG)', 3, 12, now() + interval '6 days', 'Torneo generado por seed.sql.', 'published',
  '00000000-0000-0000-0000-000000000001'
);

insert into public.registrations (tournament_id, player_id, deck_name)
select '10000000-0000-0000-0000-000000000001', id, null
from public.profiles where alias in ('Kaiba', 'Joey', 'Mai', 'Bakura', 'Tea', 'Tristan', 'Duke');

-- ───────────────────────── Historial: dos torneos finalizados ─────────────────────────
-- Partidas confirmadas en orden cronológico; el Elo se calcula con apply_elo igual que en la app.

create function pg_temp.seed_match(
  p_tournament uuid, p_round int, p_phase public.round_phase, p_table int,
  p_a text, p_b text, p_ga int, p_gb int
) returns void language plpgsql as $$
declare
  rid uuid;
  mid uuid;
  at timestamptz;
begin
  select starts_at + make_interval(hours => p_round, mins => p_table) into at
    from public.tournaments where id = p_tournament;
  select id into rid from public.rounds where tournament_id = p_tournament and number = p_round;
  if rid is null then
    insert into public.rounds (tournament_id, number, phase, created_at)
      values (p_tournament, p_round, p_phase, at) returning id into rid;
  end if;
  insert into public.matches (round_id, tournament_id, table_number, player1_id, player2_id,
    player1_games, player2_games, status, reported_by, reported_at, confirmed_at, created_at)
  select rid, p_tournament, p_table, a.id, b.id, p_ga, p_gb, 'confirmed', a.id, at, at, at
    from public.profiles a, public.profiles b where a.alias = p_a and b.alias = p_b
  returning id into mid;
  perform public.apply_elo(mid);
  update public.elo_history set created_at = at where match_id = mid;
end $$;

create function pg_temp.seed_tournament(p_id uuid, p_name text, p_days_ago int, p_positions text[]) returns void
language plpgsql as $$
begin
  insert into public.tournaments (id, name, starts_at, location, game_format, best_of, capacity,
    registration_deadline, status, swiss_rounds, top_cut, current_round, created_by)
  values (p_id, p_name, now() - make_interval(days => p_days_ago), 'Casa de Yugi', 'Avanzado (TCG)', 3, 8,
    now() - make_interval(days => p_days_ago + 1), 'finished', 3, 4, 5, '00000000-0000-0000-0000-000000000001');
  insert into public.registrations (tournament_id, player_id, final_position)
  select p_id, pr.id, pos.n
  from unnest(p_positions) with ordinality as pos(alias, n)
  join public.profiles pr on pr.alias = pos.alias;
end $$;

-- Torneo de octubre: gana Kaiba en la final contra Yugi.
select pg_temp.seed_tournament('20000000-0000-0000-0000-000000000001', 'Torneo de octubre', 45,
  array['Kaiba', 'Yugi', 'Bakura', 'Joey', 'Tea', 'Mai', 'Tristan', 'Duke']);
select pg_temp.seed_match('20000000-0000-0000-0000-000000000001', r, ph::public.round_phase, tb, a, b, ga, gb)
from (values
  (1, 'swiss', 1, 'Yugi', 'Duke', 2, 0), (1, 'swiss', 2, 'Kaiba', 'Tristan', 2, 1),
  (1, 'swiss', 3, 'Joey', 'Tea', 2, 1),  (1, 'swiss', 4, 'Mai', 'Bakura', 1, 2),
  (2, 'swiss', 1, 'Yugi', 'Kaiba', 2, 1), (2, 'swiss', 2, 'Joey', 'Bakura', 1, 2),
  (2, 'swiss', 3, 'Mai', 'Duke', 2, 0),  (2, 'swiss', 4, 'Tea', 'Tristan', 1, 1),
  (3, 'swiss', 1, 'Yugi', 'Bakura', 2, 1), (3, 'swiss', 2, 'Kaiba', 'Mai', 2, 0),
  (3, 'swiss', 3, 'Joey', 'Tristan', 2, 0), (3, 'swiss', 4, 'Tea', 'Duke', 2, 1),
  (4, 'top', 1, 'Yugi', 'Joey', 2, 1),   (4, 'top', 2, 'Bakura', 'Kaiba', 1, 2),
  (5, 'top', 1, 'Yugi', 'Kaiba', 1, 2)
) as v(r, ph, tb, a, b, ga, gb);

-- Torneo de noviembre: gana Yugi en la final contra Bakura.
select pg_temp.seed_tournament('20000000-0000-0000-0000-000000000002', 'Torneo de noviembre', 17,
  array['Yugi', 'Bakura', 'Kaiba', 'Tea', 'Mai', 'Duke', 'Joey', 'Tristan']);
select pg_temp.seed_match('20000000-0000-0000-0000-000000000002', r, ph::public.round_phase, tb, a, b, ga, gb)
from (values
  (1, 'swiss', 1, 'Kaiba', 'Mai', 2, 0), (1, 'swiss', 2, 'Yugi', 'Tea', 2, 1),
  (1, 'swiss', 3, 'Joey', 'Duke', 1, 2), (1, 'swiss', 4, 'Bakura', 'Tristan', 2, 0),
  (2, 'swiss', 1, 'Kaiba', 'Bakura', 1, 2), (2, 'swiss', 2, 'Yugi', 'Duke', 2, 0),
  (2, 'swiss', 3, 'Mai', 'Joey', 2, 1),  (2, 'swiss', 4, 'Tea', 'Tristan', 2, 0),
  (3, 'swiss', 1, 'Bakura', 'Yugi', 2, 1), (3, 'swiss', 2, 'Kaiba', 'Duke', 2, 0),
  (3, 'swiss', 3, 'Mai', 'Tea', 1, 2),   (3, 'swiss', 4, 'Joey', 'Tristan', 2, 1),
  (4, 'top', 1, 'Bakura', 'Tea', 2, 0),  (4, 'top', 2, 'Yugi', 'Kaiba', 2, 1),
  (5, 'top', 1, 'Bakura', 'Yugi', 1, 2)
) as v(r, ph, tb, a, b, ga, gb);
