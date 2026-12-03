-- app_released: aviso a todos los jugadores cuando se despliega una versión nueva
-- (catálogo en docs/notificaciones.html). Lo llama la GitHub Action
-- .github/workflows/aviso-version.yml con la clave service_role cuando Vercel termina
-- de desplegar un commit de main.

-- Versiones ya anunciadas: Vercel puede marcar el mismo commit más de una vez.
create table public.app_releases (
  version text primary key,
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.app_releases enable row level security;
create policy "ver versiones" on public.app_releases for select to authenticated using (true);

create or replace function public.announce_release(p_version text, p_body text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(trim(p_version), '') = '' or coalesce(trim(p_body), '') = '' then
    raise exception 'Faltan la versión o el texto';
  end if;
  insert into app_releases (version, body) values (p_version, left(trim(p_body), 300))
    on conflict (version) do nothing;
  if not found then return 0; end if;

  -- Solo el último aviso de versión sin leer: no se acumulan en la campana.
  delete from notifications where kind = 'app_released' and read_at is null;

  insert into notifications (user_id, kind, title, body, url)
  select id, 'app_released', 'Nueva versión de Yugioh Events', left(trim(p_body), 300), '/torneos'
  from profiles where is_active;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.announce_release(text, text) from public, anon, authenticated;
grant execute on function public.announce_release(text, text) to service_role;
