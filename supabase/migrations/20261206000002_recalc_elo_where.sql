-- recalc_elo vaciaba elo_history y reiniciaba los perfiles sin WHERE. Supabase activa
-- safeupdate en las peticiones de la API, que rechaza DELETE/UPDATE sin WHERE
-- («DELETE requires a WHERE clause»), así que corregir un resultado desde la app fallaba.
-- Mismo comportamiento, con WHERE explícito.

create or replace function public.recalc_elo()
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  delete from elo_history where true;
  update profiles set elo = s.elo_initial, peak_elo = s.elo_initial, matches_played = 0
    from app_settings s where true;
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
