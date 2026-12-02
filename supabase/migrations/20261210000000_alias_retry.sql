-- Dos registros simultáneos con el mismo alias local podían chocar en la unique
-- de profiles.alias. El trigger reintenta con un sufijo aleatorio (y, tras varios
-- intentos, con el id) en lugar de hacer fallar el alta entera.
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
      insert into profiles (id, alias, elo, peak_elo)
      values (new.id, candidate, (select elo_initial from app_settings), (select elo_initial from app_settings));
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
