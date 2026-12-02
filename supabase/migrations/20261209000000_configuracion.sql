-- Configuración editable por el admin (RF-44).

-- Tabla de rondas suizas y top según inscritos (antes fija en el código). Cada fila
-- vale hasta `max` jugadores; la usan la propuesta al cerrar y el cierre automático.
alter table public.app_settings add column format_table jsonb not null default
  '[{"max": 7, "rounds": 3, "top": 2},
    {"max": 12, "rounds": 4, "top": 4},
    {"max": 24, "rounds": 5, "top": 8},
    {"max": 40, "rounds": 6, "top": 8},
    {"max": 64, "rounds": 6, "top": 16}]';

-- Cierre automático de inscripciones con la tabla de la configuración.
create or replace function public.close_expired_registrations()
returns int language plpgsql security definer set search_path = public as $$
declare
  t record;
  n int;
  row_ jsonb;
  closed int := 0;
begin
  for t in
    select id from tournaments where status = 'published' and registration_deadline <= now() for update skip locked
  loop
    select count(*) into n from registrations where tournament_id = t.id and status = 'confirmed';
    select r into row_ from app_settings s, jsonb_array_elements(s.format_table) r
      where (r ->> 'max')::int >= n order by (r ->> 'max')::int limit 1;
    update tournaments set
      status = 'registration_closed',
      swiss_rounds = case when n < 4 then null else (row_ ->> 'rounds')::int end,
      top_cut = case when n < 4 then null else least((row_ ->> 'top')::int, n) end
    where id = t.id;
    closed := closed + 1;
  end loop;
  return closed;
end $$;

-- El admin puede recalcular todo el Elo, por ejemplo tras cambiar el factor K.
create or replace function public.admin_recalc_elo()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  perform public.recalc_elo();
end $$;
revoke execute on function public.admin_recalc_elo() from public, anon;
grant execute on function public.admin_recalc_elo() to authenticated;

-- Los perfiles nuevos ya usaban elo_initial; recalc_elo también. Nada más que cambiar.
