-- Suscripciones (RF-142 a RF-160, docs/extension-suscripciones.html).
-- El cobro es manual: el Admin activa un plan con su fecha de fin. Una sola regla decide
-- qué permite el plan de cada jugador (private.entitlement), y la usan las RPC y los
-- triggers. Al vencer no se borra nada: solo se impide crear por encima del límite.

-- ───────────────────────── Planes y ventajas ─────────────────────────
create table public.plans (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  description text check (char_length(description) <= 300),
  price_text text check (char_length(price_text) <= 40),
  sort smallint not null unique,
  -- Color de la verificación junto al alias; null en el plan gratuito.
  color text check (color in ('brand', 'gold')),
  is_active boolean not null default true
);
alter table public.plans enable row level security;
create policy "ver planes" on public.plans for select to authenticated using (true);

create table public.features (
  key text primary key,
  name text not null,
  kind text not null check (kind in ('flag', 'limit')),
  description text,
  sort smallint not null
);
alter table public.features enable row level security;
create policy "ver ventajas" on public.features for select to authenticated using (true);

-- value: en flag, 1 sí y 0 no; en limit, el número (null = sin límite). Sin fila = 0.
create table public.plan_features (
  plan_key text not null references public.plans (key) on delete cascade,
  feature_key text not null references public.features (key) on delete cascade,
  value int check (value >= 0),
  primary key (plan_key, feature_key)
);
alter table public.plan_features enable row level security;
create policy "ver ventajas por plan" on public.plan_features for select to authenticated using (true);

insert into public.plans (key, name, description, price_text, sort, color) values
  ('free', 'Duelista', 'El plan de todos: torneos, duelos, ranking, decks y ver las publicaciones.', 'Gratis', 0, null),
  ('experto', 'Duelista Experto', 'Publica fotos, ten más decks y organiza torneos.', '3 $ al mes', 1, 'brand'),
  ('legendario', 'Duelista Legendario', 'Todo sin límites: decks, fotos y publicaciones.', '6 $ al mes', 2, 'gold');

insert into public.features (key, name, kind, description, sort) values
  ('posts.publish', 'Publicar fotos', 'flag', 'Subir publicaciones. Ver, comentar y dar me gusta es para todos.', 1),
  ('posts.max_photos', 'Fotos por publicación', 'limit', null, 2),
  ('posts.per_day', 'Publicaciones al día', 'limit', null, 3),
  ('decks.max', 'Decks', 'limit', 'Los decks que ya tienes se conservan aunque venza el plan.', 4),
  ('tournaments.organize', 'Organizar torneos', 'flag', 'Además hace falta el rol Organizador, que da el Admin.', 5);

insert into public.plan_features (plan_key, feature_key, value) values
  ('free', 'posts.publish', 0), ('free', 'posts.max_photos', 0), ('free', 'posts.per_day', 0),
  ('free', 'decks.max', 3), ('free', 'tournaments.organize', 0),
  ('experto', 'posts.publish', 1), ('experto', 'posts.max_photos', 4), ('experto', 'posts.per_day', 5),
  ('experto', 'decks.max', 10), ('experto', 'tournaments.organize', 1),
  ('legendario', 'posts.publish', 1), ('legendario', 'posts.max_photos', 10), ('legendario', 'posts.per_day', 20),
  ('legendario', 'decks.max', null), ('legendario', 'tournaments.organize', 1);

-- ───────────────────────── Suscripciones ─────────────────────────
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_key text not null references public.plans (key),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  amount numeric(10, 2) check (amount >= 0),
  note text check (char_length(note) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  notice_week_at timestamptz,
  notice_day_at timestamptz,
  notice_expired_at timestamptz,
  check (ends_at > starts_at),
  check (plan_key <> 'free')
);
create index subscriptions_user on public.subscriptions (user_id, ends_at desc);
alter table public.subscriptions enable row level security;
-- El jugador ve las suyas; importes y notas de los demás solo los ve el Admin.
create policy "ver suscripciones" on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

alter table public.app_settings
  add column subscription_grace_days int not null default 3 check (subscription_grace_days between 0 and 30),
  add column payment_instructions text not null default 'Habla con el administrador para activar o renovar tu plan.'
    check (char_length(payment_instructions) <= 500);

-- Avisos que solo reciben los jugadores con cierto plan o uno superior (RF-155).
create table public.notification_kind_plans (
  kind text primary key,
  min_plan text not null references public.plans (key)
);
alter table public.notification_kind_plans enable row level security;
create policy "ver avisos de pago" on public.notification_kind_plans for select to authenticated using (true);

-- ───────────────────────── La regla ─────────────────────────
-- Plan vigente (el más alto, contando los días de gracia) o «free».
create or replace function private.plan_of(p_user uuid)
returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.plan_key
    from subscriptions s join plans p on p.key = s.plan_key
    where s.user_id = p_user and s.cancelled_at is null and s.starts_at <= now()
      and s.ends_at + make_interval(days => (select subscription_grace_days from app_settings where id = 1)) > now()
    order by p.sort desc limit 1), 'free');
$$;

-- Valor de una ventaja para el jugador: 0 si no la tiene, 2147483647 si no tiene límite.
create or replace function private.entitlement(p_user uuid, p_feature text)
returns int
language plpgsql stable security definer set search_path = public as $$
declare
  v int;
begin
  select pf.value into v from plan_features pf where pf.plan_key = private.plan_of(p_user) and pf.feature_key = p_feature;
  if not found then return 0; end if;
  return coalesce(v, 2147483647);
end $$;

revoke execute on function private.plan_of(uuid), private.entitlement(uuid, text) from public, anon;
grant execute on function private.plan_of(uuid), private.entitlement(uuid, text) to authenticated;

-- Plan del jugador con sesión, para la interfaz (RF-149).
create or replace function public.my_plan()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text := private.plan_of(me);
  ends timestamptz;
  grace int;
begin
  select subscription_grace_days into grace from app_settings where id = 1;
  select max(ends_at) into ends from subscriptions
  where user_id = me and plan_key = k and cancelled_at is null and starts_at <= now();
  return jsonb_build_object(
    'key', k,
    'ends_at', ends,
    'in_grace', ends is not null and ends <= now(),
    'grace_until', ends + make_interval(days => grace));
end $$;
revoke execute on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- Verificación junto al alias (RF-152): solo el plan, nunca importes ni fechas.
create or replace function public.plan_badges(p_users uuid[])
returns table (user_id uuid, plan_key text)
language sql stable security definer set search_path = public as $$
  select u, private.plan_of(u) from unnest(p_users[1:200]) u where private.plan_of(u) <> 'free';
$$;
revoke execute on function public.plan_badges(uuid[]) from public, anon;
grant execute on function public.plan_badges(uuid[]) to authenticated;

-- ───────────────────────── Admin ─────────────────────────
-- Activa o renueva un plan (RF-145). Si ya tiene ese plan en vigor, el nuevo periodo
-- empieza cuando acaba el actual.
create or replace function public.admin_grant_subscription(p_user uuid, p_plan text, p_months int,
                                                           p_until timestamptz, p_amount numeric, p_note text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  pl plans;
  who profiles;
  start timestamptz;
  ends timestamptz;
  sid uuid;
  tz text;
begin
  if not public.is_admin() then raise exception 'Solo el Admin gestiona suscripciones'; end if;
  select * into who from profiles where id = p_user;
  if not found then raise exception 'Ese usuario no existe'; end if;
  if who.role = 'admin' then raise exception 'La cuenta de administración no necesita plan'; end if;
  select * into pl from plans where key = p_plan;
  if not found or pl.key = 'free' then raise exception 'Elige un plan de pago'; end if;
  if not pl.is_active then raise exception 'Ese plan ya no se ofrece'; end if;

  select greatest(now(), coalesce(max(ends_at), now())) into start from subscriptions
  where user_id = p_user and plan_key = p_plan and cancelled_at is null and ends_at > now();
  if p_until is not null then
    ends := p_until;
  elsif p_months between 1 and 24 then
    ends := start + make_interval(months => p_months);
  else
    raise exception 'Elige una duración de 1 a 24 meses o una fecha de fin';
  end if;
  if ends <= start then raise exception 'La fecha de fin tiene que ser posterior a %', to_char(start, 'DD/MM/YYYY'); end if;
  if p_amount is not null and p_amount < 0 then raise exception 'El importe no puede ser negativo'; end if;

  insert into subscriptions (user_id, plan_key, starts_at, ends_at, amount, note, created_by)
  values (p_user, p_plan, start, ends, p_amount, nullif(btrim(p_note), ''), auth.uid())
  returning id into sid;

  select time_zone into tz from app_settings where id = 1;
  insert into notifications (user_id, kind, title, body, url)
  values (p_user, 'subscription_activated', format('Ya tienes el plan %s', pl.name),
          format('Hasta el %s. Mira todo lo que incluye.', to_char(ends at time zone tz, 'DD/MM/YYYY')),
          '/perfil/plan');

  perform public.log_action('platform', null, 'subscription.granted',
    jsonb_build_object('user', p_user, 'plan', pl.name, 'ends_at', ends, 'amount', p_amount));
  return sid;
end $$;

create or replace function public.admin_cancel_subscription(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s subscriptions;
begin
  if not public.is_admin() then raise exception 'Solo el Admin gestiona suscripciones'; end if;
  update subscriptions set cancelled_at = now() where id = p_id and cancelled_at is null returning * into s;
  if not found then raise exception 'Esa suscripción no existe o ya está cancelada'; end if;
  perform public.log_action('platform', null, 'subscription.cancelled',
    jsonb_build_object('user', s.user_id, 'plan', (select name from plans where key = s.plan_key), 'ends_at', s.ends_at));
end $$;

-- Editar un plan y sus ventajas (RF-142, RF-143). p_features: {"decks.max": 10, "posts.publish": 1, ...};
-- un null en un límite es «sin límite».
create or replace function public.admin_update_plan(p_key text, p_name text, p_description text,
                                                    p_price_text text, p_features jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
  f record;
  before jsonb;
begin
  if not public.is_admin() then raise exception 'Solo el Admin edita los planes'; end if;
  if not exists (select 1 from plans where key = p_key) then raise exception 'Ese plan no existe'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Ponle un nombre al plan'; end if;
  select jsonb_object_agg(feature_key, value) into before from plan_features where plan_key = p_key;

  update plans set name = btrim(p_name), description = nullif(btrim(p_description), ''),
                   price_text = nullif(btrim(p_price_text), '')
  where key = p_key;
  for f in select key, kind from features loop
    if p_features ? f.key then
      insert into plan_features (plan_key, feature_key, value)
      values (p_key, f.key, case when f.kind = 'flag' then least(coalesce((p_features ->> f.key)::int, 0), 1)
                                 else (p_features ->> f.key)::int end)
      on conflict (plan_key, feature_key) do update set value = excluded.value;
    end if;
  end loop;

  perform public.log_action('platform', null, 'plan.updated',
    jsonb_build_object('plan', btrim(p_name), 'before', before,
      'after', (select jsonb_object_agg(feature_key, value) from plan_features where plan_key = p_key)));
end $$;

create or replace function public.admin_update_subscription_settings(p_grace_days int, p_instructions text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo el Admin cambia la configuración'; end if;
  if p_grace_days not between 0 and 30 then raise exception 'Los días de gracia van de 0 a 30'; end if;
  update app_settings set subscription_grace_days = p_grace_days,
                          payment_instructions = coalesce(nullif(btrim(p_instructions), ''), payment_instructions)
  where id = 1;
  perform public.log_action('platform', null, 'settings.updated',
    jsonb_build_object('subscription_grace_days', p_grace_days));
end $$;

revoke execute on function public.admin_grant_subscription(uuid, text, int, timestamptz, numeric, text),
  public.admin_cancel_subscription(uuid), public.admin_update_plan(text, text, text, text, jsonb),
  public.admin_update_subscription_settings(int, text) from public, anon;
grant execute on function public.admin_grant_subscription(uuid, text, int, timestamptz, numeric, text),
  public.admin_cancel_subscription(uuid), public.admin_update_plan(text, text, text, text, jsonb),
  public.admin_update_subscription_settings(int, text) to authenticated;

-- ───────────────────────── Ventajas en las reglas ─────────────────────────
-- Decks (RF-154): el límite fijo de 3 (20261214000001_decks) pasa a depender del plan. Se
-- comprueba al crear, importar o copiar; los decks que ya hay se conservan.
create or replace function public.max_decks() returns integer
language sql stable security definer set search_path = public as $$
  select private.entitlement(auth.uid(), 'decks.max')
$$;

create or replace function public.enforce_deck_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  lim int := private.entitlement(new.owner_id, 'decks.max');
begin
  -- Bloqueo por jugador: dos altas a la vez no pueden saltarse el límite.
  perform pg_advisory_xact_lock(hashtext('decks:' || new.owner_id::text));
  if (select count(*) from decks where owner_id = new.owner_id) >= lim then
    raise exception 'Tu plan permite % decks. Mira «Mi plan» para tener más.', lim using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_deck_limit() from public, anon, authenticated;

-- Publicar (RF-153): ventaja, fotos por publicación y publicaciones al día según el plan.
create or replace function public.create_post(p_id uuid, p_caption text, p_aspect text,
                                              p_comments_enabled boolean, p_photos jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := private.require_player();
  prefix text := me::text || '/' || p_id::text || '/';
  n int := coalesce(jsonb_array_length(p_photos), 0);
  max_photos int := least(private.entitlement(me, 'posts.max_photos'), 10);
  per_day int := private.entitlement(me, 'posts.per_day');
  ph jsonb;
  i int := 0;
begin
  if (select role from profiles where id = me) = 'admin' then
    raise exception 'La cuenta de administración no publica';
  end if;
  if private.entitlement(me, 'posts.publish') < 1 then
    raise exception 'Publicar fotos es parte de los planes de pago. Mira «Mi plan».';
  end if;
  if n < 1 then raise exception 'Añade al menos una foto'; end if;
  if n > max_photos then raise exception 'Tu plan admite hasta % fotos por publicación', max_photos; end if;
  if (select count(*) from posts where author_id = me and created_at > now() - interval '1 day') >= per_day then
    raise exception 'Tu plan permite % publicaciones al día. Vuelve a intentarlo mañana.', per_day;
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

-- Organizar (RF-160): además del rol Organizador, hace falta un plan con la ventaja.
-- Los torneos que ya organiza los sigue gestionando aunque venza el plan.
create or replace function public.create_tournament(
  p_name text, p_starts_at timestamptz, p_location text, p_game_format text, p_best_of int,
  p_capacity int, p_deadline timestamptz, p_description text, p_publish boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  perform public.require_active();
  if not public.is_organizer() then raise exception 'Solo los organizadores pueden crear torneos'; end if;
  if private.entitlement(auth.uid(), 'tournaments.organize') < 1 then
    raise exception 'Para crear torneos necesitas un plan de pago. Mira «Mi plan».';
  end if;
  perform public.check_tournament_fields(p_name, p_starts_at, p_game_format, p_best_of, p_capacity, p_deadline);
  if not exists (select 1 from app_settings where p_game_format = any (game_formats)) then
    raise exception 'Ese formato de juego no está en la configuración';
  end if;
  perform public.check_organizer_limits(p_capacity, true);

  insert into tournaments (name, starts_at, location, game_format, best_of, capacity, registration_deadline,
                           description, status, created_by)
  values (trim(p_name), p_starts_at, nullif(trim(p_location), ''), p_game_format, p_best_of, p_capacity, p_deadline,
          nullif(trim(p_description), ''), case when p_publish then 'published' else 'draft' end::tournament_status, auth.uid())
  returning id into tid;
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (tid, auth.uid(), 'owner', auth.uid());
  perform public.log_action('tournament', tid, 'tournament.created',
    jsonb_build_object('name', trim(p_name), 'published', p_publish));
  return tid;
end $$;

-- Avisos de pago (RF-155): si el destinatario no tiene el plan mínimo, el aviso no se guarda.
create or replace function private.notifications_plan_filter()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  need int;
begin
  select p.sort into need from notification_kind_plans k join plans p on p.key = k.min_plan where k.kind = new.kind;
  if need is null then return new; end if;
  if (select sort from plans where key = private.plan_of(new.user_id)) < need then return null; end if;
  return new;
end $$;
create trigger notifications_plan_filter before insert on public.notifications
  for each row execute function private.notifications_plan_filter();

-- ───────────────────────── Vencimientos (RF-156, RF-157) ─────────────────────────
-- Avisa 7 días y 1 día antes del fin y cuando acaban los días de gracia. Solo mira la
-- última suscripción de cada jugador: si renovó, la anterior no avisa.
create or replace function public.send_subscription_notices()
returns int
language plpgsql security definer set search_path = public as $$
declare
  s record;
  grace int;
  total int := 0;
begin
  select subscription_grace_days into grace from app_settings where id = 1;
  for s in
    select x.*, p.name as plan_name from subscriptions x join plans p on p.key = x.plan_key
    where x.cancelled_at is null and x.notice_expired_at is null
      and x.ends_at <= now() + interval '7 days'
      and not exists (select 1 from subscriptions y where y.user_id = x.user_id and y.id <> x.id
                        and y.cancelled_at is null and y.ends_at > x.ends_at)
    for update of x skip locked
  loop
    if s.ends_at + make_interval(days => grace) <= now() then
      insert into notifications (user_id, kind, title, body, url)
      values (s.user_id, 'subscription_expired', format('Tu plan %s ha vencido', s.plan_name),
              'Sigues teniendo todo lo que creaste. Para volver a publicar o crear más decks, renueva tu plan.',
              '/perfil/plan');
      update subscriptions set notice_expired_at = now(), notice_day_at = coalesce(notice_day_at, now()),
                               notice_week_at = coalesce(notice_week_at, now()) where id = s.id;
      total := total + 1;
    elsif s.ends_at > now() and s.ends_at <= now() + interval '1 day' and s.notice_day_at is null then
      insert into notifications (user_id, kind, title, body, url)
      values (s.user_id, 'subscription_expiring', format('Tu plan %s vence en menos de un día', s.plan_name),
              format('Después tienes %s días de gracia. Lo que creaste se conserva.', grace), '/perfil/plan');
      update subscriptions set notice_day_at = now(), notice_week_at = coalesce(notice_week_at, now()) where id = s.id;
      total := total + 1;
    elsif s.ends_at > now() + interval '1 day' and s.notice_week_at is null then
      insert into notifications (user_id, kind, title, body, url)
      values (s.user_id, 'subscription_expiring', format('Tu plan %s vence en %s días', s.plan_name,
                ceil(extract(epoch from s.ends_at - now()) / 86400)::int),
              'Renuévalo para seguir publicando y conservar tus ventajas. Lo que creaste se conserva.', '/perfil/plan');
      update subscriptions set notice_week_at = now() where id = s.id;
      total := total + 1;
    end if;
  end loop;
  return total;
end $$;
revoke execute on function public.send_subscription_notices() from public, anon, authenticated;

select cron.schedule('avisos-suscripciones', '17 * * * *', $$select public.send_subscription_notices()$$);
