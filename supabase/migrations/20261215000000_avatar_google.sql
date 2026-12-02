-- Foto de perfil de Google: quien entra con «Continuar con Google» usa su foto de Google
-- como avatar mientras no suba una propia. Nunca sustituye una foto que ya tenga.

-- La foto que da Google (avatar_url o picture) viene a 96 px («=s96-c»); la portada del
-- perfil va a todo el ancho, así que se pide a 512 px.
create or replace function public.google_avatar(meta jsonb)
returns text
language sql immutable set search_path = public as $$
  select case
    when url ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' then regexp_replace(url, '=s\d+(-c)?$', '=s512-c')
  end
  from (select coalesce(nullif(meta ->> 'avatar_url', ''), nullif(meta ->> 'picture', '')) as url) m;
$$;

-- Alta: igual que antes (alias único con reintentos) y, si viene de Google, su foto.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text := coalesce(nullif(new.raw_user_meta_data ->> 'alias', ''), split_part(new.email, '@', 1));
  candidate text := left(regexp_replace(base, '[^a-zA-Z0-9_]', '', 'g'), 20);
  intento int := 0;
begin
  if char_length(candidate) < 2 then candidate := 'duelista'; end if;

  loop
    begin
      insert into profiles (id, alias, elo, peak_elo, avatar_url)
      values (new.id, candidate, (select elo_initial from app_settings), (select elo_initial from app_settings),
              google_avatar(new.raw_user_meta_data));
      return new;
    exception when unique_violation then
      intento := intento + 1;
      if intento > 10 then
        candidate := left(candidate, 12) || replace(new.id::text, '-', '');
        candidate := left(candidate, 24);
      else
        candidate := left(candidate, 16) || floor(random() * 9000 + 1000)::int;
      end if;
    end;
  end loop;
end $$;

-- Quien ya tenía cuenta con email y luego entra con Google: Supabase actualiza sus
-- metadatos en ese momento; si aún no tiene foto, se toma la de Google.
create or replace function public.sync_google_avatar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update profiles set avatar_url = google_avatar(new.raw_user_meta_data)
  where id = new.id and avatar_url is null and google_avatar(new.raw_user_meta_data) is not null;
  return new;
end $$;

drop trigger if exists on_auth_user_meta_updated on auth.users;
create trigger on_auth_user_meta_updated
  after update of raw_user_meta_data on auth.users
  for each row when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.sync_google_avatar();

-- Los que ya entraron con Google y siguen sin foto.
update public.profiles p set avatar_url = public.google_avatar(u.raw_user_meta_data)
from auth.users u
where u.id = p.id and p.avatar_url is null and public.google_avatar(u.raw_user_meta_data) is not null;

revoke execute on function public.google_avatar(jsonb), public.sync_google_avatar() from public, anon, authenticated;
