-- Datos de prueba SOLO para desarrollo local (se cargan con `npm run db:reset`).
-- Todos los usuarios tienen la contraseña: duelo1234

do $$
declare
  players text[][] := array[
    ['00000000-0000-0000-0000-000000000001', 'kaiba@local.test',  'Kaiba'],
    ['00000000-0000-0000-0000-000000000002', 'yugi@local.test',   'Yugi'],
    ['00000000-0000-0000-0000-000000000003', 'joey@local.test',   'Joey'],
    ['00000000-0000-0000-0000-000000000004', 'mai@local.test',    'Mai'],
    ['00000000-0000-0000-0000-000000000005', 'bakura@local.test', 'Bakura'],
    ['00000000-0000-0000-0000-000000000006', 'tea@local.test',    'Tea'],
    ['00000000-0000-0000-0000-000000000007', 'tristan@local.test','Tristan'],
    ['00000000-0000-0000-0000-000000000008', 'duke@local.test',   'Duke'],
    ['00000000-0000-0000-0000-000000000009', 'admin@local.test',  'Admin']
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

-- Admin es la cuenta de administración: no juega ni organiza (RF-114).
-- Kaiba organiza los torneos del seed y juega en ellos.
update public.profiles set role = 'admin' where alias = 'Admin';
update public.profiles set role = 'organizer' where alias = 'Kaiba';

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

-- Dueño de cada torneo (RF-60): quien lo creó (Kaiba). Duke también es organizador.
insert into public.tournament_staff (tournament_id, user_id, kind, added_by)
select id, created_by, 'owner', created_by from public.tournaments where created_by is not null;
update public.profiles set role = 'organizer' where alias = 'Duke';

-- Planes de prueba (RF-145): organizar torneos pide un plan de pago. Kaiba es Legendario y
-- Duke, Experto; el resto juega con el plan gratuito.
insert into public.subscriptions (user_id, plan_key, starts_at, ends_at, note)
select id, case alias when 'Kaiba' then 'legendario' else 'experto' end, now() - interval '1 day', now() + interval '1 year', 'Seed'
from public.profiles where alias in ('Kaiba', 'Duke');

-- ───────────────────────── Cartas de prueba ─────────────────────────
-- Unas pocas para probar la interfaz sin red. El catálogo completo se carga con
-- `bun run cards:sync` (ver scripts/sync-cards.ts).
insert into public.cards (id, name, name_es, search_text, kind, frame_type, type_line, is_extra, race, attribute, level, link_rating, link_markers, scale, atk, def, archetype, description, description_es, ban_tcg, tcg_date, image_ids) values
(89631139, 'Blue-Eyes White Dragon', 'Dragón Blanco de Ojos Azules', '|blue eyes white dragon|dragon blanco de ojos azules|', 'monster', 'normal', 'Normal Monster', false, 'Dragon', 'LIGHT', 8, null, null, null, 3000, 2500, 'Blue-Eyes', 'This legendary dragon is a powerful engine of destruction. Virtually invincible, very few have faced this awesome creature and lived to tell the tale.', 'Este legendario dragón es una poderosa máquina de destrucción. Virtualmente invencible, muy pocos se han enfrentado a esta impresionante criatura y han vivido para contarlo.', null, '2002-03-08', '{89631139}'),
(46986414, 'Dark Magician', 'Mago Oscuro', '|dark magician|mago oscuro|', 'monster', 'normal', 'Normal Monster', false, 'Spellcaster', 'DARK', 7, null, null, null, 2500, 2100, 'Dark Magician', 'The ultimate wizard in terms of attack and defense.', 'El más grande de los magos en cuanto al ataque y la defensa.', null, '2002-03-08', '{46986414}'),
(55144522, 'Pot of Greed', 'Olla de la Codicia', '|pot of greed|olla de la codicia|', 'spell', 'spell', 'Normal Spell', false, 'Normal', null, null, null, null, null, null, null, null, 'Draw 2 cards.', 'Roba 2 cartas.', 'Forbidden', '2002-03-08', '{55144522}'),
(44095762, 'Mirror Force', 'Fuerza Espejo', '|mirror force|fuerza espejo|', 'trap', 'trap', 'Normal Trap', false, 'Normal', null, null, null, null, null, null, null, null, 'When an opponent''s monster declares an attack: Destroy all your opponent''s Attack Position monsters.', 'Cuando un monstruo de tu adversario declare un ataque: destruye todos los monstruos en Posición de Ataque que controle tu adversario.', null, '2002-10-14', '{44095762}'),
(84013237, 'Number 39: Utopia', 'Número 39: Utopía', '|number 39 utopia|numero 39 utopia|', 'monster', 'xyz', 'XYZ Monster', true, 'Warrior', 'LIGHT', 4, null, null, null, 2500, 2000, 'Utopia', '2 Level 4 monsters', '2 monstruos de Nivel 4', null, '2011-02-08', '{84013237}');
