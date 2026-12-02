-- Endurecimiento de permisos: quitar EXECUTE público a las funciones de servidor.
-- La app las llama por RPC con el rol authenticated; las auxiliares las ejecuta
-- su dueño desde otras funciones SECURITY DEFINER o desde triggers.

-- Quitar a las funciones que ya existen.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure::text as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn.firma);
  end loop;
end $$;

-- Y no concederlo por defecto a las que creen migraciones futuras.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Lista explícita de RPC que puede llamar la interfaz. Cualquier función nueva
-- tendrá que añadirse aquí (o en su propia migración) para ser callable.
grant execute on function public.reserve_spot(uuid, text) to authenticated;
grant execute on function public.release_spot(uuid) to authenticated;
grant execute on function public.report_result(uuid, integer, integer) to authenticated;
grant execute on function public.confirm_result(uuid) to authenticated;
grant execute on function public.dispute_result(uuid) to authenticated;
grant execute on function public.admin_set_result(uuid, integer, integer) to authenticated;
grant execute on function public.close_registration(uuid, integer, integer) to authenticated;
grant execute on function public.reopen_registration(uuid) to authenticated;
grant execute on function public.set_structure(uuid, integer, integer) to authenticated;
grant execute on function public.admin_add_registration(uuid, uuid) to authenticated;
grant execute on function public.admin_remove_registration(uuid, uuid) to authenticated;
grant execute on function public.cancel_tournament(uuid) to authenticated;
grant execute on function public.create_round(uuid, integer, jsonb) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- close_swiss llega con la migración del top cut; si ya está aplicada, también
-- debe quedar disponible para la app (sin hacerla pública).
do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'close_swiss'
  ) then
    grant execute on function public.close_swiss(uuid, jsonb, jsonb) to authenticated;
  end if;
end $$;

-- Funciones internas: Supabase concede EXECUTE a authenticated por defecto,
-- así que se retira de forma explícita para que no se llamen por RPC.
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.protect_profile_fields() from authenticated;
revoke execute on function public.guard_tournament_status() from authenticated;
revoke execute on function public.require_active() from authenticated;
revoke execute on function public.require_admin() from authenticated;

-- Las dos funciones trigger no tenían search_path fijo (aviso del advisor).
alter function public.protect_profile_fields() set search_path = public;
alter function public.guard_tournament_status() set search_path = public;

-- auth.uid() se evalúa una vez por consulta en lugar de una vez por fila.
drop policy if exists "editar mi perfil" on public.profiles;
create policy "editar mi perfil" on public.profiles for update to authenticated
  using ((id = (select auth.uid())) or (select public.is_admin()))
  with check ((id = (select auth.uid())) or (select public.is_admin()));
