-- Recordatorio del torneo (tournament_reminder) y preferencias de push por tipo de aviso.
-- Ver docs/notificaciones.html.

-- ───────────────────────── Recordatorio del torneo ─────────────────────────

-- Zona horaria para escribir la hora en los avisos (la misma que NEXT_PUBLIC_TIME_ZONE)
-- y cuántas horas antes de empezar se recuerda el torneo.
alter table public.app_settings
  add column time_zone text not null default 'America/Caracas',
  add column reminder_hours int not null default 3 check (reminder_hours between 1 and 48);

-- Cuándo se envió el recordatorio; vuelve a null si cambia la hora del torneo.
alter table public.tournaments add column reminder_sent_at timestamptz;

create or replace function public.reset_tournament_reminder()
returns trigger language plpgsql as $$
begin
  if new.starts_at is distinct from old.starts_at then new.reminder_sent_at := null; end if;
  return new;
end $$;

create trigger tournaments_reset_reminder
  before update of starts_at on public.tournaments
  for each row execute function public.reset_tournament_reminder();

-- Avisa a los inscritos confirmados de los torneos que empiezan dentro de
-- app_settings.reminder_hours. Corre con pg_cron; devuelve cuántos avisos creó.
create or replace function public.send_tournament_reminders()
returns int language plpgsql security definer set search_path = public as $$
declare
  s app_settings;
  t tournaments;
  local_start timestamp;
  total int := 0;
  added int;
begin
  select * into s from app_settings where id = 1;
  for t in
    select * from tournaments
    where status in ('published', 'registration_closed')
      and reminder_sent_at is null
      and starts_at > now()
      and starts_at <= now() + make_interval(hours => s.reminder_hours)
    for update skip locked
  loop
    local_start := t.starts_at at time zone s.time_zone;
    insert into notifications (user_id, kind, tournament_id, title, body, url)
    select r.player_id, 'tournament_reminder', t.id,
           format('%s juegas: %s',
                  case when local_start::date = (now() at time zone s.time_zone)::date then 'Hoy' else 'Mañana' end,
                  t.name),
           format('Empieza a las %s%s. %s',
                  to_char(local_start, 'HH24:MI'),
                  coalesce(' en ' || nullif(trim(t.location), ''), ''),
                  case when t.status = 'published'
                       then 'Si no puedes ir, libera tu puesto para el siguiente.'
                       else 'Si no puedes ir, avisa a quien lo organiza.' end),
           '/torneos/' || t.id
    from registrations r
    where r.tournament_id = t.id and r.status = 'confirmed';
    get diagnostics added = row_count;
    total := total + added;
    update tournaments set reminder_sent_at = now() where id = t.id;
  end loop;
  return total;
end $$;

select cron.schedule('recordar-torneos', '*/10 * * * *', $$select public.send_tournament_reminders()$$);

-- ───────────────────────── Preferencias de push ─────────────────────────

-- Categorías de aviso que el jugador no quiere recibir en el móvil. La campana de
-- Avisos las sigue mostrando: solo se silencia el push.
alter table public.profiles add column push_muted text[] not null default '{}';

-- Categoría de cada tipo de aviso. Los tipos sin categoría se envían siempre.
create or replace function public.notification_category(p_kind text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_kind in ('round_paired', 'result_reported', 'result_resolved') then 'partidas'
    when p_kind in ('waitlist_promoted', 'tournament_cancelled', 'tournament_reminder') then 'torneos'
    when p_kind = 'open_challenge' or p_kind like 'challenge\_%' or p_kind like 'duel\_%' then 'duelos'
    when p_kind like 'recipe\_%' then 'recetas'
    when p_kind = 'app_released' then 'novedades'
  end
$$;

create or replace function public.set_push_muted(p_category text, p_muted boolean)
returns text[] language plpgsql security definer set search_path = public as $$
declare v text[];
begin
  if auth.uid() is null then raise exception 'Inicia sesión para cambiar tus avisos'; end if;
  if p_category not in ('partidas', 'torneos', 'duelos', 'recetas', 'novedades') then
    raise exception 'Tipo de aviso desconocido';
  end if;
  update profiles
     set push_muted = case when p_muted then array(select distinct unnest(push_muted || p_category))
                           else array_remove(push_muted, p_category) end
   where id = auth.uid()
  returning push_muted into v;
  return v;
end $$;

-- El envío (de 20261218000000_notificaciones_push.sql), ahora respetando push_muted.
create or replace function public.send_push_for_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text := public.push_setting('push_webhook_url');
  v_secret text := public.push_setting('push_webhook_secret');
  v_subs jsonb;
begin
  if v_url is null or v_secret is null then return null; end if;

  if exists (select 1 from profiles
             where id = new.user_id and public.notification_category(new.kind) = any (push_muted)) then
    return null;
  end if;

  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'keys', jsonb_build_object('p256dh', p256dh, 'auth', auth)))
    into v_subs
    from push_subscriptions where user_id = new.user_id;
  if v_subs is null then return null; end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'title', new.title,
      'body', new.body,
      'url', coalesce(new.url, '/torneos/' || new.tournament_id, '/avisos'),
      'tag', 'aviso-' || new.id,
      'subscriptions', v_subs),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 10000
  );
  return null;
exception when others then
  -- Una notificación push nunca debe impedir que se cree el aviso.
  raise warning 'push no enviado (aviso %): %', new.id, sqlerrm;
  return null;
end $$;

-- ───────────────────────── Permisos ─────────────────────────
revoke execute on function public.send_tournament_reminders() from public, anon, authenticated;
revoke execute on function public.reset_tournament_reminder() from public, anon, authenticated;
revoke execute on function public.send_push_for_notification() from public, anon, authenticated;
revoke execute on function public.set_push_muted(text, boolean) from public, anon;
grant execute on function public.set_push_muted(text, boolean) to authenticated;
