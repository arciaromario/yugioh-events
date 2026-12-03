-- Notificaciones push (catálogo en docs/notificaciones.html).
--
-- Cada fila nueva de notifications (la campana de Avisos) se envía también como
-- notificación push a los dispositivos del jugador: un trigger llama con pg_net a la
-- ruta /api/push de la web, que la firma con VAPID y la entrega con Web Push.
--
-- Configuración en Supabase Vault (si falta, los avisos se crean igual pero sin push):
--   select vault.create_secret('https://yugioh-events.vercel.app/api/push', 'push_webhook_url');
--   select vault.create_secret('<el mismo valor que PUSH_WEBHOOK_SECRET en Vercel>', 'push_webhook_secret');

create extension if not exists pg_net with schema extensions;

-- Enlace que abre el aviso (en la app y al tocar la notificación).
alter table public.notifications add column url text;

-- ───────────────────────── Dispositivos ─────────────────────────
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "ver mis dispositivos" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

-- Guarda (o reasigna, si en ese navegador entró otra cuenta) la suscripción del dispositivo.
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Suscripción no válida';
  end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end $$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
end $$;

-- Lee un valor de Supabase Vault. Solo para las funciones de este archivo.
create or replace function public.push_setting(p_name text)
returns text language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_name order by created_at desc limit 1;
$$;

-- /api/push borra los dispositivos que ya no existen (Web Push responde 404 o 410).
-- Se llama sin sesión, así que exige el mismo secreto que usa el trigger.
create or replace function public.prune_push_subscriptions(p_secret text, p_endpoints text[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_secret is null or p_secret is distinct from public.push_setting('push_webhook_secret') then
    raise exception 'No autorizado';
  end if;
  delete from push_subscriptions where endpoint = any (p_endpoints);
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────────────────── Envío ─────────────────────────
create or replace function public.send_push_for_notification()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text := public.push_setting('push_webhook_url');
  v_secret text := public.push_setting('push_webhook_secret');
  v_subs jsonb;
begin
  if v_url is null or v_secret is null then return null; end if;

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

create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.send_push_for_notification();

-- ───────────────────────── Eventos ─────────────────────────

-- Nombre de la ronda: «Ronda 3 de 4» en el suizo; «Semifinal», «Final»… en el top.
create or replace function public.round_label(p_round uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  r rounds;
  t tournaments;
  stage int;
  size int;
begin
  select * into r from rounds where id = p_round;
  select * into t from tournaments where id = r.tournament_id;
  if r.phase = 'swiss' then
    return case when t.swiss_rounds is not null then format('Ronda %s de %s', r.number, t.swiss_rounds)
                else format('Ronda %s', r.number) end;
  end if;
  select count(*) into stage from rounds
    where tournament_id = r.tournament_id and phase = 'top' and number <= r.number;
  size := coalesce(t.top_cut, 2) / (2 ^ (stage - 1))::int;
  return case size when 2 then 'Final' when 4 then 'Semifinal' when 8 then 'Cuartos de final'
                   when 16 then 'Octavos de final' else 'Top cut' end;
end $$;

-- round_paired, result_reported y result_resolved (ver docs/notificaciones.html).
create or replace function public.notify_match_events()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  label text;
  a1 text;
  a2 text;
  rival uuid;
  reporter text;
  mine int;
  theirs int;
  title text;
begin
  select * into t from tournaments where id = new.tournament_id;
  label := public.round_label(new.round_id);
  select alias into a1 from profiles where id = new.player1_id;
  select alias into a2 from profiles where id = new.player2_id;

  if tg_op = 'INSERT' then
    -- Nueva ronda emparejada (también al volver a emparejar).
    if new.player2_id is null then
      insert into notifications (user_id, kind, tournament_id, title, body, url)
      values (new.player1_id, 'round_paired', t.id, format('%s: tienes bye', label),
              format('«%s»: esta ronda no juegas y cuenta como victoria 2-0.', t.name), '/torneos/' || t.id);
    else
      insert into notifications (user_id, kind, tournament_id, title, body, url)
      values (new.player1_id, 'round_paired', t.id, format('%s: mesa %s contra %s', label, new.table_number, a2),
              format('«%s». Al terminar, reporta el resultado en Mi partida.', t.name), '/mi-partida'),
             (new.player2_id, 'round_paired', t.id, format('%s: mesa %s contra %s', label, new.table_number, a1),
              format('«%s». Al terminar, reporta el resultado en Mi partida.', t.name), '/mi-partida');
    end if;
    return null;
  end if;

  if new.player2_id is null then return null; end if;

  -- Tu rival reportó el resultado (o lo cambió): pedirle al otro que lo confirme.
  if new.status = 'reported' and new.reported_by is not null
     and (old.status is distinct from 'reported'
          or old.reported_by is distinct from new.reported_by
          or old.player1_games is distinct from new.player1_games
          or old.player2_games is distinct from new.player2_games) then
    rival := case when new.reported_by = new.player1_id then new.player2_id else new.player1_id end;
    reporter := case when new.reported_by = new.player1_id then a1 else a2 end;
    mine := case when rival = new.player1_id then new.player1_games else new.player2_games end;
    theirs := case when rival = new.player1_id then new.player2_games else new.player1_games end;
    insert into notifications (user_id, kind, tournament_id, title, body, url)
    values (rival, 'result_reported', t.id, format('%s reportó el resultado', reporter),
            format('%s, «%s»: %s %s-%s. Confírmalo en Mi partida o dispútalo si no es correcto.',
                   label, t.name, case when mine > theirs then 'ganaste' else 'perdiste' end, mine, theirs),
            '/mi-partida');
    return null;
  end if;

  -- Disputa resuelta por el admin, o resultado ya confirmado que el admin corrige.
  if new.status = 'confirmed' and not new.walkover
     and (old.status = 'disputed'
          or (old.status = 'confirmed'
              and (old.player1_games is distinct from new.player1_games
                   or old.player2_games is distinct from new.player2_games))) then
    title := case when old.status = 'disputed' then 'Disputa resuelta' else 'Resultado corregido' end;
    insert into notifications (user_id, kind, tournament_id, title, body, url)
    select p, 'result_resolved', t.id, title,
           format('%s, «%s»: el resultado queda %s %s-%s %s.',
                  label, t.name, a1, new.player1_games, new.player2_games, a2),
           '/torneos/' || t.id
    from unnest(array[new.player1_id, new.player2_id]) as p;
  end if;
  return null;
exception when others then
  -- Avisar nunca debe impedir emparejar una ronda ni guardar un resultado.
  raise warning 'aviso de partida no creado (%): %', new.id, sqlerrm;
  return null;
end $$;

create trigger matches_notify
  after insert or update on public.matches
  for each row execute function public.notify_match_events();

-- waitlist_promoted: alguien liberó un puesto y entra el primero de la lista de espera.
create or replace function public.notify_waitlist_promoted()
returns trigger language plpgsql security definer set search_path = public as $$
declare t tournaments;
begin
  select * into t from tournaments where id = new.tournament_id;
  insert into notifications (user_id, kind, tournament_id, title, body, url)
  values (new.player_id, 'waitlist_promoted', t.id, 'Ya tienes puesto',
          format('Se liberó un puesto en «%s» y es tuyo. Si al final no puedes ir, libéralo para el siguiente.', t.name),
          '/torneos/' || t.id);
  return null;
exception when others then
  raise warning 'aviso de lista de espera no creado: %', sqlerrm;
  return null;
end $$;

create trigger registrations_waitlist_promoted
  after update of status on public.registrations
  for each row when (old.status = 'waitlist' and new.status = 'confirmed')
  execute function public.notify_waitlist_promoted();

-- tournament_cancelled ya existía (cancel_tournament); se le pone su enlace a los antiguos.
update public.notifications set url = '/torneos/' || tournament_id
  where kind = 'tournament_cancelled' and url is null and tournament_id is not null;

-- ───────────────────────── Permisos ─────────────────────────
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
-- Sin sesión, pero protegida por el secreto.
revoke execute on function public.prune_push_subscriptions(text, text[]) from public;
grant execute on function public.prune_push_subscriptions(text, text[]) to anon, authenticated;
-- Internas.
revoke execute on function public.push_setting(text) from public, anon, authenticated;
revoke execute on function public.send_push_for_notification() from public, anon, authenticated;
revoke execute on function public.round_label(uuid) from public, anon, authenticated;
revoke execute on function public.notify_match_events() from public, anon, authenticated;
revoke execute on function public.notify_waitlist_promoted() from public, anon, authenticated;
