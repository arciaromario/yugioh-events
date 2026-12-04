-- A quién seguir (RF-126): primero los jugadores con los que más has jugado (torneos y
-- duelos confirmados), después los mejores del ranking. Nunca a ti, a quien ya sigues, a
-- los admins, a cuentas desactivadas ni a nadie con quien haya un bloqueo en cualquier sentido.
create or replace function public.suggested_follows(p_limit int default 8)
returns table (id uuid, alias text, avatar_url text, games int, elo_rank int)
language sql stable security definer set search_path = public
as $$
  with me as (select auth.uid() as uid),
  played as (
    select case when m.player1_id = me.uid then m.player2_id else m.player1_id end as other, count(*)::int as n
    from public.matches m, me
    where m.status = 'confirmed' and m.player2_id is not null
      and (m.player1_id = me.uid or m.player2_id = me.uid)
    group by 1
  ),
  ranked as (
    select p.id, rank() over (order by p.elo desc)::int as r
    from public.profiles p where p.role <> 'admin' and p.is_active
  )
  select p.id, p.alias, p.avatar_url, coalesce(pl.n, 0), rk.r
  from public.profiles p
  cross join me
  join ranked rk on rk.id = p.id
  left join played pl on pl.other = p.id
  where me.uid is not null and p.id <> me.uid
    and not exists (select 1 from public.follows f where f.follower_id = me.uid and f.followee_id = p.id)
    and not exists (select 1 from public.blocks b
      where (b.blocker_id = me.uid and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me.uid))
  order by coalesce(pl.n, 0) desc, rk.r, p.alias
  limit least(greatest(p_limit, 1), 20);
$$;

revoke execute on function public.suggested_follows(int) from public, anon;
grant execute on function public.suggested_follows(int) to authenticated;
