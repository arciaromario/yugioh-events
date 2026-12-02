-- Endurecimiento de permisos: quitar EXECUTE público a las funciones de servidor.
-- La app las llama por RPC con el rol authenticated; las auxiliares las ejecuta
-- su dueño desde otras funciones SECURITY DEFINER o desde triggers.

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
    execute format('revoke execute on function %s from public, anon', fn.firma);
  end loop;
end $$;

-- Sí se concede a authenticated lo que la interfaz necesita. La lista se calcula
-- en tiempo de migración para incluir también las funciones del top cut.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure::text as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname not in (
        'apply_elo',             -- interna: solo la llama confirm_result
        'handle_new_user',       -- trigger de auth.users
        'protect_profile_fields',-- trigger de profiles
        'guard_tournament_status',-- trigger de tournaments
        'require_active',        -- auxiliar interna
        'require_admin'          -- auxiliar interna
      )
  loop
    execute format('grant execute on function %s to authenticated', fn.firma);
  end loop;
end $$;

-- Supabase concede EXECUTE a authenticated por defecto también a las auxiliares;
-- se quita de forma explícita para que no puedan llamarse por RPC.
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
