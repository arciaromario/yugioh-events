-- Red social de fotos (RF-115 a RF-139, ver docs/extension-red-social.html).
-- Publicaciones de 1 a 10 fotos con pie de foto, me gusta, comentarios con un nivel de
-- respuestas, reenvío a jugadores que sigues, denuncias y moderación del admin.
-- Límites anti-spam (RF-138): 20 publicaciones al día, 60 comentarios y 30 reenvíos por hora.
-- La app escribe solo mediante las funciones de abajo; las tablas no tienen políticas
-- de escritura.

-- Funciones auxiliares que usan las políticas. Viven en un esquema que la API no expone,
-- así nadie puede llamarlas por RPC para averiguar si otro jugador le ha bloqueado.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.can_see_author(p_author uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_author = auth.uid() or not public.is_blocked(p_author, auth.uid())
$$;
revoke execute on function private.can_see_author from public, anon;
grant execute on function private.can_see_author to authenticated;

-- ───────────────────────── Tablas ─────────────────────────
create table public.posts (
  id uuid primary key,                                   -- lo genera el cliente: es la carpeta de las fotos
  author_id uuid not null references public.profiles (id) on delete cascade,
  caption text check (char_length(caption) <= 2200),
  aspect text not null default 'square' check (aspect in ('square', 'portrait')),
  comments_enabled boolean not null default true,
  likes_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  hidden_at timestamptz,                                 -- oculta por el admin tras una denuncia
  hidden_by uuid references public.profiles (id) on delete set null
);
create index posts_author_recent on public.posts (author_id, created_at desc);
create index posts_recent on public.posts (created_at desc);

create table public.post_photos (
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position between 0 and 9),
  path text not null,
  thumb_path text not null,
  width int not null check (width between 1 and 4096),
  height int not null check (height between 1 and 4096),
  alt text check (char_length(alt) <= 300),
  primary key (post_id, position)
);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user on public.post_likes (user_id);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.post_comments (id) on delete cascade,  -- un solo nivel
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index post_comments_post on public.post_comments (post_id, created_at);
create index post_comments_author_recent on public.post_comments (author_id, created_at desc);

create table public.post_shares (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.posts (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index post_shares_from_recent on public.post_shares (from_id, created_at desc);

create table public.content_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  comment_id uuid references public.post_comments (id) on delete cascade,
  reason text not null check (reason in ('spam', 'ofensivo', 'inapropiado', 'otro')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  action text check (action in ('hide', 'dismiss'))
);
create unique index content_reports_once on public.content_reports
  (reporter_id, post_id, coalesce(comment_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index content_reports_open on public.content_reports (created_at) where resolved_at is null;

-- ───────────────────────── RLS ─────────────────────────
alter table public.posts enable row level security;
alter table public.post_photos enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_shares enable row level security;
alter table public.content_reports enable row level security;

-- Se ven las publicaciones de todos (como un perfil público), salvo las ocultas por el
-- admin y las de jugadores con bloqueo de por medio. El autor y el admin ven todo lo suyo.
create policy "ver publicaciones" on public.posts for select to authenticated
  using (author_id = (select auth.uid()) or public.is_admin()
         or (hidden_at is null and private.can_see_author(author_id)));
create policy "ver fotos" on public.post_photos for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id));
create policy "ver me gusta" on public.post_likes for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id) and private.can_see_author(user_id));
create policy "ver comentarios" on public.post_comments for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id) and private.can_see_author(author_id));
create policy "ver mis reenvíos" on public.post_shares for select to authenticated
  using (from_id = (select auth.uid()) or to_id = (select auth.uid()));
create policy "admin ve denuncias" on public.content_reports for select to authenticated
  using (public.is_admin() or reporter_id = (select auth.uid()));

-- ───────────────────────── Fotos (Storage) ─────────────────────────
-- Bucket de lectura pública (la ruta lleva dos uuid). Cada jugador escribe solo en su
-- carpeta: posts/<user_id>/<post_id>/<n>.webp y <n>-t.webp (miniatura).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "publicación: subir la propia" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "publicación: ver la propia" on storage.objects for select to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "publicación: borrar la propia" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ───────────────────────── Funciones ─────────────────────────
create or replace function private.require_player()
returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Inicia sesión para continuar'; end if;
  if not exists (select 1 from profiles where id = me and is_active) then
    raise exception 'Tu cuenta está desactivada';
  end if;
  return me;
end $$;
revoke execute on function private.require_player from public, anon;
grant execute on function private.require_player to authenticated;

-- Crea la publicación cuando las fotos ya están subidas (RF-115, RF-116).
-- p_photos: [{path, thumb_path, width, height, alt}] en orden.
create or replace function public.create_post(p_id uuid, p_caption text, p_aspect text,
                                              p_comments_enabled boolean, p_photos jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  prefix text := me::text || '/' || p_id::text || '/';
  n int := coalesce(jsonb_array_length(p_photos), 0);
  ph jsonb;
  i int := 0;
begin
  if (select role from profiles where id = me) = 'admin' then
    raise exception 'La cuenta de administración no publica';
  end if;
  if n < 1 then raise exception 'Añade al menos una foto'; end if;
  if n > 10 then raise exception 'Una publicación admite hasta 10 fotos'; end if;
  if (select count(*) from posts where author_id = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Has llegado al límite de 20 publicaciones al día. Vuelve a intentarlo mañana.';
  end if;
  insert into posts (id, author_id, caption, aspect, comments_enabled)
  values (p_id, me, nullif(btrim(p_caption), ''), coalesce(p_aspect, 'square'), coalesce(p_comments_enabled, true));
  for ph in select * from jsonb_array_elements(p_photos) loop
    if not (ph->>'path' like prefix || '%' and ph->>'thumb_path' like prefix || '%') then
      raise exception 'Foto no válida';
    end if;
    insert into post_photos (post_id, position, path, thumb_path, width, height, alt)
    values (p_id, i, ph->>'path', ph->>'thumb_path', (ph->>'width')::int, (ph->>'height')::int,
            nullif(btrim(ph->>'alt'), ''));
    i := i + 1;
  end loop;
  return p_id;
end $$;

-- Editar el pie de foto y si admite comentarios (RF-118).
create or replace function public.update_post(p_post uuid, p_caption text, p_comments_enabled boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.require_player();
begin
  update posts
     set caption = nullif(btrim(p_caption), ''), comments_enabled = coalesce(p_comments_enabled, comments_enabled),
         edited_at = case when caption is distinct from nullif(btrim(p_caption), '') then now() else edited_at end
   where id = p_post and author_id = me;
  if not found then raise exception 'Solo el autor puede editar la publicación'; end if;
end $$;

-- Borrar una publicación (RF-118). Devuelve las rutas de las fotos para que el cliente
-- las borre del bucket (Storage no se puede tocar desde SQL).
create or replace function public.delete_post(p_post uuid)
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  paths text[];
begin
  if not exists (select 1 from posts where id = p_post and author_id = me) then
    raise exception 'Solo el autor puede borrar la publicación';
  end if;
  select coalesce(array_agg(x), '{}') into paths
    from post_photos, unnest(array[path, thumb_path]) x where post_id = p_post;
  delete from notifications where url = '/publicaciones/' || p_post;
  delete from posts where id = p_post;
  return paths;
end $$;

-- Me gusta / quitar me gusta (RF-128). El aviso al autor se agrupa: mientras no lo lea,
-- se actualiza el mismo aviso en vez de crear uno por cada me gusta.
create or replace function public.toggle_like(p_post uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  p posts;
  liked boolean;
  who text;
  link text := '/publicaciones/' || p_post;
  others int;
begin
  select * into p from posts where id = p_post and hidden_at is null;
  if not found or public.is_blocked(p.author_id, me) then raise exception 'Esta publicación ya no está disponible'; end if;

  delete from post_likes where post_id = p_post and user_id = me;
  liked := not found;
  if liked then
    insert into post_likes (post_id, user_id) values (p_post, me);
  end if;
  update posts set likes_count = likes_count + case when liked then 1 else -1 end
   where id = p_post returning likes_count into p.likes_count;

  if liked and p.author_id <> me then
    select alias into who from profiles where id = me;
    others := p.likes_count - 1;
    update notifications
       set title = case when others > 0 then who || ' y ' || others || case when others = 1 then ' persona más' else ' personas más' end
                        else who end || ' indicaron que les gusta tu publicación',
           body = 'Ya son ' || p.likes_count || ' me gusta.', created_at = now()
     where user_id = p.author_id and kind = 'post_liked' and url = link and read_at is null;
    if not found then
      insert into notifications (user_id, kind, title, body, url)
      values (p.author_id, 'post_liked', who || ' indicó que le gusta tu publicación',
              coalesce(left(p.caption, 80), 'Toca para verla.'), link);
    end if;
  end if;
  return jsonb_build_object('liked', liked, 'likes', p.likes_count);
end $$;

-- Comentar o responder (RF-130). Responder a una respuesta cuelga del comentario
-- original: solo hay un nivel.
create or replace function public.add_comment(p_post uuid, p_body text, p_parent uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  p posts;
  parent post_comments;
  v_body text := btrim(p_body);
  v_id uuid;
  who text;
  link text := '/publicaciones/' || p_post;
begin
  select * into p from posts where id = p_post and hidden_at is null;
  if not found or public.is_blocked(p.author_id, me) then raise exception 'Esta publicación ya no está disponible'; end if;
  if not p.comments_enabled and p.author_id <> me then raise exception 'Los comentarios están desactivados'; end if;
  if v_body is null or v_body = '' then raise exception 'Escribe un comentario'; end if;
  if char_length(v_body) > 500 then raise exception 'El comentario admite hasta 500 caracteres'; end if;
  if (select count(*) from post_comments where author_id = me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Has comentado mucho en poco tiempo. Espera un rato.';
  end if;
  if p_parent is not null then
    select * into parent from post_comments where id = p_parent and post_id = p_post;
    if not found or parent.deleted_at is not null then raise exception 'Ese comentario ya no existe'; end if;
    if parent.parent_id is not null then
      select * into parent from post_comments where id = parent.parent_id;
    end if;
    if public.is_blocked(parent.author_id, me) then raise exception 'No puedes responder a este comentario'; end if;
  end if;

  insert into post_comments (post_id, author_id, parent_id, body)
  values (p_post, me, parent.id, v_body) returning id into v_id;
  update posts set comments_count = comments_count + 1 where id = p_post;

  select alias into who from profiles where id = me;
  if p.author_id <> me then
    insert into notifications (user_id, kind, title, body, url)
    values (p.author_id, 'post_commented', who || ' comentó tu publicación', left(v_body, 140), link || '#c-' || v_id);
  end if;
  if parent.id is not null and parent.author_id <> me and parent.author_id <> p.author_id then
    insert into notifications (user_id, kind, title, body, url)
    values (parent.author_id, 'comment_replied', who || ' respondió a tu comentario', left(v_body, 140), link || '#c-' || v_id);
  end if;
  return v_id;
end $$;

-- Borrar un comentario (RF-131): su autor, el autor de la publicación o el admin. Si tiene
-- respuestas queda como «Comentario eliminado»; si no, desaparece.
create or replace function public.delete_comment(p_comment uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c post_comments;
begin
  if me is null then raise exception 'Inicia sesión para continuar'; end if;
  select * into c from post_comments where id = p_comment and deleted_at is null;
  if not found then raise exception 'Ese comentario ya no existe'; end if;
  if not (c.author_id = me or public.is_admin()
          or exists (select 1 from posts where id = c.post_id and author_id = me)) then
    raise exception 'No puedes borrar este comentario';
  end if;
  perform private.remove_comment(c);
end $$;

create or replace function private.remove_comment(c public.post_comments)
returns void
language plpgsql security definer set search_path = public as $$
declare removed int;
begin
  if exists (select 1 from post_comments where parent_id = c.id and deleted_at is null) then
    update post_comments set deleted_at = now(), body = '·' where id = c.id;
    removed := 1;
  else
    -- Sin respuestas vivas: se borra con las respuestas ya eliminadas que colgaran de él.
    delete from post_comments where id = c.id;
    removed := 1;
    -- Si era la última respuesta de un comentario eliminado, ese también sobra.
    delete from post_comments pc where pc.id = c.parent_id and pc.deleted_at is not null
      and not exists (select 1 from post_comments r where r.parent_id = pc.id);
  end if;
  update posts set comments_count = greatest(comments_count - removed, 0) where id = c.post_id;
  delete from notifications where kind in ('post_commented', 'comment_replied') and url like '%#c-' || c.id;
end $$;
revoke execute on function private.remove_comment from public, anon, authenticated;

-- Reenviar a jugadores que sigues (RF-134). Devuelve a cuántos llegó.
create or replace function public.share_post(p_post uuid, p_to uuid[])
returns int
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  p posts;
  who text;
  n int;
begin
  select * into p from posts where id = p_post and hidden_at is null;
  if not found or public.is_blocked(p.author_id, me) then raise exception 'Esta publicación ya no está disponible'; end if;
  if coalesce(cardinality(p_to), 0) = 0 then raise exception 'Elige al menos un jugador'; end if;
  if cardinality(p_to) > 20 then raise exception 'Puedes reenviarla a 20 jugadores a la vez'; end if;
  if (select count(*) from post_shares where from_id = me and created_at > now() - interval '1 hour') + cardinality(p_to) > 30 then
    raise exception 'Has reenviado mucho en poco tiempo. Espera un rato.';
  end if;
  select alias into who from profiles where id = me;

  with dest as (
    select distinct f.followee_id as id from follows f
     where f.follower_id = me and f.followee_id = any (p_to)
       and not public.is_blocked(f.followee_id, p.author_id)
  ), s as (
    insert into post_shares (post_id, from_id, to_id) select p_post, me, id from dest returning to_id
  ), nt as (
    insert into notifications (user_id, kind, title, body, url)
    select to_id, 'post_shared', who || ' te envió una publicación',
           coalesce(left(p.caption, 80), 'Toca para verla.'), '/publicaciones/' || p_post from s
    returning 1
  )
  select count(*) into n from nt;
  if n = 0 then raise exception 'Solo puedes reenviarla a jugadores que sigues'; end if;
  return n;
end $$;

-- Denunciar una publicación o un comentario (RF-137).
create or replace function public.report_content(p_post uuid, p_comment uuid, p_reason text, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := private.require_player();
begin
  if not exists (select 1 from posts where id = p_post) then raise exception 'Esta publicación ya no está disponible'; end if;
  if p_comment is not null and not exists (select 1 from post_comments where id = p_comment and post_id = p_post) then
    raise exception 'Ese comentario ya no existe';
  end if;
  if p_reason not in ('spam', 'ofensivo', 'inapropiado', 'otro') then raise exception 'Elige un motivo'; end if;
  insert into content_reports (reporter_id, post_id, comment_id, reason, note)
  values (me, p_post, p_comment, p_reason, nullif(btrim(p_note), ''))
  on conflict do nothing;
end $$;

-- El admin resuelve una denuncia (RF-137): ocultar el contenido o descartarla. Resuelve a
-- la vez todas las denuncias abiertas del mismo contenido y queda en la bitácora.
create or replace function public.admin_moderate(p_report bigint, p_action text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  r content_reports;
  c post_comments;
begin
  if not public.is_admin() then raise exception 'Solo el admin modera el contenido'; end if;
  if p_action not in ('hide', 'dismiss') then raise exception 'Acción no válida'; end if;
  select * into r from content_reports where id = p_report;
  if not found then raise exception 'La denuncia no existe'; end if;

  if p_action = 'hide' then
    if r.comment_id is null then
      update posts set hidden_at = now(), hidden_by = auth.uid() where id = r.post_id and hidden_at is null;
    else
      select * into c from post_comments where id = r.comment_id and deleted_at is null;
      if found then perform private.remove_comment(c); end if;
    end if;
  end if;
  update content_reports set resolved_at = now(), resolved_by = auth.uid(), action = p_action
   where resolved_at is null and post_id = r.post_id and comment_id is not distinct from r.comment_id;
  perform public.log_action('platform', null,
    case when p_action = 'hide' then case when r.comment_id is null then 'post.hidden' else 'comment.removed' end
         else 'report.dismissed' end,
    jsonb_build_object('post', r.post_id, 'comment', r.comment_id, 'reason', r.reason));
end $$;

-- El admin vuelve a mostrar una publicación oculta.
create or replace function public.admin_unhide_post(p_post uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el admin modera el contenido'; end if;
  update posts set hidden_at = null, hidden_by = null where id = p_post;
  perform public.log_action('platform', null, 'post.unhidden', jsonb_build_object('post', p_post));
end $$;

revoke execute on function public.create_post, public.update_post, public.delete_post, public.toggle_like,
  public.add_comment, public.delete_comment, public.share_post, public.report_content,
  public.admin_moderate, public.admin_unhide_post from public, anon;
grant execute on function public.create_post, public.update_post, public.delete_post, public.toggle_like,
  public.add_comment, public.delete_comment, public.share_post, public.report_content,
  public.admin_moderate, public.admin_unhide_post to authenticated;

-- ───────────────────────── Avisos ─────────────────────────
-- Los avisos de publicaciones van en la categoría «social» (se silencian juntos en el móvil).
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_kind in ('round_paired', 'result_reported', 'result_resolved') then 'partidas'
    when p_kind in ('waitlist_promoted', 'tournament_cancelled', 'tournament_reminder') then 'torneos'
    when p_kind = 'open_challenge' or p_kind like 'challenge\_%' or p_kind like 'duel\_%' then 'duelos'
    when p_kind like 'recipe\_%' then 'recetas'
    when p_kind in ('achievement_earned', 'new_follower', 'post_liked', 'post_commented', 'comment_replied', 'post_shared') then 'social'
    when p_kind = 'app_released' then 'novedades'
  end
$$;
