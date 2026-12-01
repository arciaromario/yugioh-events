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
