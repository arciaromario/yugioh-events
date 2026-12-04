-- Inicio de Publicaciones con las de todos (RF-124, RF-126): primero las tuyas y las de
-- quien sigues, luego las de los demás; dentro de cada grupo, de la más nueva a la más
-- antigua. SECURITY INVOKER: la RLS de posts ya oculta lo de quien te bloqueó o bloqueaste.
create or replace function public.feed_post_ids(p_limit int, p_offset int)
returns table (id uuid, followed boolean)
language sql stable security invoker set search_path = public
as $$
  select p.id,
    (p.author_id = auth.uid() or exists (
      select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id
    )) as followed
  from public.posts p
  where p.hidden_at is null
  order by 2 desc, p.created_at desc, p.id
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
$$;

revoke execute on function public.feed_post_ids(int, int) from public, anon;
grant execute on function public.feed_post_ids(int, int) to authenticated;
