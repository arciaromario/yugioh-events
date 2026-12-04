-- Límites anti-spam configurables (RF-138) y espacio usado por las fotos (RF-139).
-- Las publicaciones al día ya dependen del plan (ventaja posts.per_day); aquí pasan a
-- app_settings los comentarios y reenvíos por hora, que estaban fijos en 60 y 30.

alter table public.app_settings
  add column comments_per_hour int not null default 60 check (comments_per_hour between 1 and 1000),
  add column shares_per_hour int not null default 30 check (shares_per_hour between 1 and 500),
  -- Espacio de Storage que da el plan de Supabase (1 GB en el gratuito), para comparar.
  add column storage_limit_mb int not null default 1024 check (storage_limit_mb between 100 and 1048576);

create or replace function public.admin_update_settings(p_settings jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  before_ jsonb;
  after_ jsonb;
  changes jsonb := '{}';
  k text;
begin
  perform public.require_admin();
  select to_jsonb(s) into before_ from app_settings s where id = 1;
  update app_settings set
    elo_initial = coalesce((p_settings ->> 'elo_initial')::int, elo_initial),
    k_base = coalesce((p_settings ->> 'k_base')::int, k_base),
    k_provisional = coalesce((p_settings ->> 'k_provisional')::int, k_provisional),
    provisional_games = coalesce((p_settings ->> 'provisional_games')::int, provisional_games),
    ranking_min_matches = coalesce((p_settings ->> 'ranking_min_matches')::int, ranking_min_matches),
    confirm_timeout_minutes = coalesce((p_settings ->> 'confirm_timeout_minutes')::int, confirm_timeout_minutes),
    organizer_max_open = coalesce((p_settings ->> 'organizer_max_open')::int, organizer_max_open),
    organizer_max_capacity = coalesce((p_settings ->> 'organizer_max_capacity')::int, organizer_max_capacity),
    duel_weekly_cap = coalesce((p_settings ->> 'duel_weekly_cap')::int, duel_weekly_cap),
    challenge_ttl_hours = coalesce((p_settings ->> 'challenge_ttl_hours')::int, challenge_ttl_hours),
    max_pending_challenges = coalesce((p_settings ->> 'max_pending_challenges')::int, max_pending_challenges),
    comments_per_hour = coalesce((p_settings ->> 'comments_per_hour')::int, comments_per_hour),
    shares_per_hour = coalesce((p_settings ->> 'shares_per_hour')::int, shares_per_hour),
    storage_limit_mb = coalesce((p_settings ->> 'storage_limit_mb')::int, storage_limit_mb),
    game_formats = case when p_settings ? 'game_formats'
                        then array(select jsonb_array_elements_text(p_settings -> 'game_formats'))
                        else game_formats end,
    format_table = coalesce(p_settings -> 'format_table', format_table)
  where id = 1;
  select to_jsonb(s) into after_ from app_settings s where id = 1;
  for k in select jsonb_object_keys(after_) loop
    if before_ -> k is distinct from after_ -> k then
      changes := changes || jsonb_build_object(k, jsonb_build_array(before_ -> k, after_ -> k));
    end if;
  end loop;
  if changes <> '{}' then perform public.log_action('platform', null, 'settings.updated', changes); end if;
end $$;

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
  if (select count(*) from post_comments where author_id = me and created_at > now() - interval '1 hour')
     >= (select comments_per_hour from app_settings where id = 1) then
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
  if (select count(*) from post_shares where from_id = me and created_at > now() - interval '1 hour') + cardinality(p_to)
     > (select shares_per_hour from app_settings where id = 1) then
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

-- Espacio usado en el bucket de publicaciones (solo admins).
create or replace function public.admin_storage_usage()
returns table (bytes bigint, files int)
language plpgsql stable security definer set search_path = public, storage as $$
begin
  perform public.require_admin();
  return query
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint, count(*)::int
    from storage.objects o where o.bucket_id = 'posts';
end $$;

revoke execute on function public.admin_storage_usage() from public, anon;
grant execute on function public.admin_storage_usage() to authenticated;
