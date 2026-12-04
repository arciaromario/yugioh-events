-- Opcionales de la red social y de suscripciones:
--   RF-132 me gusta en los comentarios
--   RF-133/RF-136 menciones con @alias y su aviso (mentioned)
--   RF-141 publicaciones guardadas (privadas)
--   RF-119 vincular una publicación a un torneo o a una receta
--   RF-91  comentarios en las recetas (aviso recipe_commented)
--   RF-158 resumen diario al Admin con los planes que vencen (aviso admin_plans_digest)

-- ───────────────────────── RF-132: me gusta en comentarios ─────────────────────────
alter table public.post_comments add column likes_count int not null default 0;

create table public.comment_likes (
  comment_id uuid not null references public.post_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index comment_likes_user on public.comment_likes (user_id);
alter table public.comment_likes enable row level security;
create policy "ver me gusta de comentarios" on public.comment_likes for select to authenticated
  using (exists (select 1 from post_comments c where c.id = comment_id) and private.can_see_author(user_id));

create or replace function public.toggle_comment_like(p_comment uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  c post_comments;
  p posts;
  liked boolean;
begin
  select * into c from post_comments where id = p_comment;
  if not found or c.deleted_at is not null then raise exception 'Ese comentario ya no existe'; end if;
  select * into p from posts where id = c.post_id and hidden_at is null;
  if not found or public.is_blocked(p.author_id, me) or public.is_blocked(c.author_id, me) then
    raise exception 'Esta publicación ya no está disponible';
  end if;

  delete from comment_likes where comment_id = p_comment and user_id = me;
  liked := not found;
  if liked then
    insert into comment_likes (comment_id, user_id) values (p_comment, me);
  end if;
  update post_comments set likes_count = likes_count + case when liked then 1 else -1 end
   where id = p_comment returning likes_count into c.likes_count;
  return jsonb_build_object('liked', liked, 'likes', c.likes_count);
end $$;

-- ───────────────────────── RF-141: guardadas ─────────────────────────
create table public.post_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index post_saves_recent on public.post_saves (user_id, created_at desc);
alter table public.post_saves enable row level security;
-- Privadas: solo las ve quien guarda.
create policy "ver mis guardadas" on public.post_saves for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.toggle_save(p_post uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  p posts;
begin
  delete from post_saves where user_id = me and post_id = p_post;
  if found then return false; end if;
  select * into p from posts where id = p_post and hidden_at is null;
  if not found or public.is_blocked(p.author_id, me) then raise exception 'Esta publicación ya no está disponible'; end if;
  insert into post_saves (user_id, post_id) values (me, p_post);
  return true;
end $$;

-- ───────────────────────── RF-119: vincular a torneo o receta ─────────────────────────
alter table public.posts
  add column tournament_id uuid references public.tournaments (id) on delete set null,
  add column recipe_id uuid references public.recipes (id) on delete set null,
  add constraint posts_one_link check (num_nonnulls(tournament_id, recipe_id) <= 1);

-- Solo el autor. El torneo tiene que ser uno en el que jugaste (o que organizas) y la
-- receta, una tuya publicada. Sin los dos, quita el vínculo.
create or replace function public.set_post_link(p_post uuid, p_tournament uuid, p_recipe uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.require_player();
begin
  if not exists (select 1 from posts where id = p_post and author_id = me) then
    raise exception 'Solo el autor puede cambiar la publicación';
  end if;
  if p_tournament is not null and p_recipe is not null then
    raise exception 'Vincula un torneo o una receta, no los dos';
  end if;
  if p_tournament is not null and not exists (
       select 1 from registrations where tournament_id = p_tournament and player_id = me and status <> 'waitlist'
       union all select 1 from tournaments where id = p_tournament and created_by = me) then
    raise exception 'Solo puedes vincular un torneo en el que jugaste';
  end if;
  if p_recipe is not null and not exists (
       select 1 from recipes where id = p_recipe and author_id = me and unpublished_at is null) then
    raise exception 'Solo puedes vincular una de tus recetas publicadas';
  end if;
  update posts set tournament_id = p_tournament, recipe_id = p_recipe where id = p_post;
end $$;

-- ───────────────────────── RF-133: menciones ─────────────────────────
-- Avisa a los @alias de p_text que no estaban ya en p_old (al editar), salvo a quien
-- escribe, a los de p_skip (ya reciben otro aviso), a cuentas desactivadas y a quien
-- tenga bloqueo de por medio. Como mucho 10 por texto.
create or replace function private.notify_mentions(p_text text, p_old text, p_actor uuid,
                                                   p_where text, p_url text, p_skip uuid[] default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if p_text is null or position('@' in p_text) = 0 then return; end if;
  select alias into who from profiles where id = p_actor;
  insert into notifications (user_id, kind, title, body, url)
  select pr.id, 'mentioned', who || ' te mencionó en ' || p_where, left(p_text, 140), p_url
    from profiles pr
   where lower(pr.alias) in (
           select lower(m[1]) from regexp_matches(p_text, '@([[:alnum:]_.-]{2,24})', 'g') as m
           except
           select lower(m[1]) from regexp_matches(coalesce(p_old, ''), '@([[:alnum:]_.-]{2,24})', 'g') as m
           limit 10)
     and pr.is_active and pr.id <> p_actor and not (pr.id = any (p_skip))
     and not public.is_blocked(pr.id, p_actor);
exception when others then
  raise warning 'notify_mentions: %', sqlerrm;
end $$;
revoke execute on function private.notify_mentions from public, anon, authenticated;

create or replace function private.posts_mentions()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.hidden_at is null then
    perform private.notify_mentions(new.caption, case when tg_op = 'UPDATE' then old.caption end,
                                    new.author_id, 'una publicación', '/publicaciones/' || new.id);
  end if;
  return null;
end $$;
create trigger posts_mentions after insert or update of caption on public.posts
  for each row execute function private.posts_mentions();

create or replace function private.post_comments_mentions()
returns trigger
language plpgsql security definer set search_path = public as $$
declare skip uuid[];
begin
  -- El autor de la publicación y el del comentario al que responde ya reciben su aviso.
  select array_remove(array[p.author_id, pc.author_id], null) into skip
    from posts p left join post_comments pc on pc.id = new.parent_id
   where p.id = new.post_id;
  perform private.notify_mentions(new.body, null, new.author_id, 'un comentario',
                                  '/publicaciones/' || new.post_id || '#c-' || new.id, coalesce(skip, '{}'));
  return null;
end $$;
create trigger post_comments_mentions after insert on public.post_comments
  for each row execute function private.post_comments_mentions();

-- ───────────────────────── RF-91: comentarios en recetas ─────────────────────────
create table public.recipe_comments (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index recipe_comments_recipe on public.recipe_comments (recipe_id, created_at);
create index recipe_comments_author_recent on public.recipe_comments (author_id, created_at desc);
alter table public.recipe_comments enable row level security;
create policy "ver comentarios de recetas" on public.recipe_comments for select to authenticated
  using (exists (select 1 from recipes r where r.id = recipe_id) and private.can_see_author(author_id));

create or replace function public.add_recipe_comment(p_recipe uuid, p_body text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  r recipes;
  v_body text := btrim(p_body);
  v_id uuid;
  who text;
begin
  select * into r from recipes where id = p_recipe and unpublished_at is null;
  if not found or public.is_blocked(r.author_id, me) then raise exception 'Esta receta ya no está disponible'; end if;
  if v_body is null or v_body = '' then raise exception 'Escribe un comentario'; end if;
  if char_length(v_body) > 500 then raise exception 'El comentario admite hasta 500 caracteres'; end if;
  if (select count(*) from recipe_comments where author_id = me and created_at > now() - interval '1 hour')
     >= (select comments_per_hour from app_settings where id = 1) then
    raise exception 'Has comentado mucho en poco tiempo. Espera un rato.';
  end if;

  insert into recipe_comments (recipe_id, author_id, body) values (p_recipe, me, v_body) returning id into v_id;
  if r.author_id <> me then
    select alias into who from profiles where id = me;
    insert into notifications (user_id, kind, title, body, url)
    values (r.author_id, 'recipe_commented', who || ' comentó tu receta «' || r.title || '»', left(v_body, 140),
            '/recetas/' || r.id || '#rc-' || v_id);
  end if;
  perform private.notify_mentions(v_body, null, me, 'un comentario de una receta',
                                  '/recetas/' || r.id || '#rc-' || v_id, array[r.author_id]);
  return v_id;
end $$;

-- Lo borran su autor, el autor de la receta y el Admin.
create or replace function public.delete_recipe_comment(p_comment uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  delete from recipe_comments c
   using recipes r
   where c.id = p_comment and r.id = c.recipe_id
     and (c.author_id = me or r.author_id = me or public.is_admin());
  if not found then raise exception 'No puedes borrar este comentario'; end if;
end $$;

-- ───────────────────────── RF-158: resumen diario al Admin ─────────────────────────
create or replace function public.send_admin_plans_digest()
returns int
language plpgsql security definer set search_path = public as $$
declare
  expiring int;
  names text;
  pending int;
  total int := 0;
begin
  -- Último plan vigente de cada jugador que vence en los próximos 7 días.
  select count(*), string_agg(alias, ', ' order by ends_at) filter (where rn <= 5)
    into expiring, names
    from (select pr.alias, x.ends_at, row_number() over (order by x.ends_at) as rn
            from subscriptions x join profiles pr on pr.id = x.user_id
           where x.cancelled_at is null and x.ends_at > now() and x.ends_at <= now() + interval '7 days'
             and not exists (select 1 from subscriptions y where y.user_id = x.user_id and y.id <> x.id
                               and y.cancelled_at is null and y.ends_at > x.ends_at)) t;
  select count(*) into pending from plan_requests where status = 'pending';
  if expiring = 0 and pending = 0 then return 0; end if;

  insert into notifications (user_id, kind, title, body, url)
  select a.id, 'admin_plans_digest', 'Resumen de planes',
         concat_ws(' · ',
           case when expiring = 1 then '1 plan vence en 7 días: ' || names
                when expiring > 1 then expiring || ' planes vencen en 7 días: ' || names
                  || case when expiring > 5 then '…' else '' end end,
           case when pending = 1 then '1 solicitud por aprobar'
                when pending > 1 then pending || ' solicitudes por aprobar' end),
         '/admin/suscripciones'
    from profiles a where a.role = 'admin' and a.is_active;
  get diagnostics total = row_count;
  return total;
end $$;
revoke execute on function public.send_admin_plans_digest from public, anon, authenticated;

select cron.schedule('resumen-planes-admin', '41 12 * * *', $$select public.send_admin_plans_digest()$$);

-- ───────────────────────── Avisos y permisos ─────────────────────────
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_kind in ('round_paired', 'result_reported', 'result_resolved') then 'partidas'
    when p_kind in ('waitlist_promoted', 'tournament_cancelled', 'tournament_reminder') then 'torneos'
    when p_kind = 'open_challenge' or p_kind like 'challenge\_%' or p_kind like 'duel\_%' then 'duelos'
    when p_kind like 'recipe\_%' then 'recetas'
    when p_kind in ('achievement_earned', 'new_follower', 'post_liked', 'post_commented', 'comment_replied',
                    'post_shared', 'mentioned') then 'social'
    when p_kind = 'app_released' then 'novedades'
  end
$$;

revoke execute on function public.toggle_comment_like, public.toggle_save, public.set_post_link,
  public.add_recipe_comment, public.delete_recipe_comment from public, anon;
grant execute on function public.toggle_comment_like, public.toggle_save, public.set_post_link,
  public.add_recipe_comment, public.delete_recipe_comment to authenticated;
