-- Gestor de duelo (RF-101 a RF-108 y RF-112 de docs/extension-jugador.html).
--
-- Con un solo móvil el gestor vive entero en el navegador (funciona sin conexión) y al
-- terminar reporta con report_duel_one_device(): el resultado queda pendiente de que el
-- rival lo confirme desde su móvil o lo cierre un admin (RF-112).
--
-- Con cada jugador en su móvil, la partida es una lista de eventos (cambios de LP,
-- moneda, dado, turnos, temporizador, fin de partida…) en duel_events, que los dos
-- móviles reciben por Realtime y reproducen igual. El guardado automático (RF-103 y
-- RF-107) solo lo acepta finish_duel_auto() si los dos lo tienen activado y los dos
-- confirmaron el ganador de cada partida: el marcador sale de esas confirmaciones.

alter table public.matches add column single_device boolean not null default false;

create table public.duel_sessions (
  match_id uuid primary key references public.matches (id) on delete cascade,
  starting_lp int not null default 8000 check (starting_lp between 100 and 99999),
  started_by uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now()
);

create table public.duel_events (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'lp', 'half', 'undo', 'redo', 'turn', 'coin', 'dice', 'first', 'timer',
    'surrender', 'game_confirm', 'game_cancel', 'autosave')),
  payload jsonb not null default '{}' check (pg_column_size(payload) < 1024),
  created_at timestamptz not null default now()
);
create index duel_events_match on public.duel_events (match_id, id);

alter table public.duel_sessions enable row level security;
alter table public.duel_events enable row level security;
-- Los ven los dos jugadores (y los admins). Solo se escriben con las RPC de abajo.
create policy "ver mi gestor" on public.duel_sessions for select to authenticated
  using (public.is_admin() or exists (select 1 from public.matches m where m.id = match_id
         and (select auth.uid()) in (m.player1_id, m.player2_id)));
create policy "ver eventos de mi gestor" on public.duel_events for select to authenticated
  using (public.is_admin() or exists (select 1 from public.matches m where m.id = match_id
         and (select auth.uid()) in (m.player1_id, m.player2_id)));

alter publication supabase_realtime add table public.duel_sessions, public.duel_events;

-- Partida de duelo sin resultado en la que juega quien llama. Falla si no.
create or replace function public.my_open_duel(p_match uuid)
returns matches language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_active();
  select * into m from matches where id = p_match;
  if not found or m.challenge_id is null or auth.uid() not in (m.player1_id, m.player2_id) then
    raise exception 'No juegas este duelo';
  end if;
  if m.status <> 'pending' then raise exception 'Este duelo ya tiene resultado'; end if;
  return m;
end $$;

-- Abre el gestor con dos móviles (o se une al que abrió el rival).
create or replace function public.start_duel_session(p_match uuid, p_starting_lp int default 8000)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.my_open_duel(p_match);
  if p_starting_lp is null or p_starting_lp not between 100 and 99999 then
    raise exception 'Los LP iniciales tienen que estar entre 100 y 99.999';
  end if;
  insert into duel_sessions (match_id, starting_lp, started_by) values (p_match, p_starting_lp, auth.uid())
  on conflict (match_id) do nothing;
end $$;

create or replace function public.push_duel_event(p_match uuid, p_kind text, p_payload jsonb default '{}')
returns bigint language plpgsql security definer set search_path = public as $$
declare
  m matches;
  eid bigint;
  w uuid;
begin
  m := public.my_open_duel(p_match);
  if not exists (select 1 from duel_sessions where match_id = p_match) then
    raise exception 'El gestor de este duelo no está abierto';
  end if;
  if jsonb_typeof(coalesce(p_payload, '{}')) <> 'object' then raise exception 'Evento no válido'; end if;
  if p_kind = 'game_confirm' then
    w := nullif(p_payload ->> 'winner', '')::uuid;
    if w is null or w not in (m.player1_id, m.player2_id) or (p_payload ->> 'game') !~ '^[0-9]{1,2}$' then
      raise exception 'Confirmación de partida no válida';
    end if;
  elsif p_kind = 'game_cancel' and (p_payload ->> 'game') !~ '^[0-9]{1,2}$' then
    raise exception 'Evento no válido';
  elsif p_kind = 'autosave' and jsonb_typeof(p_payload -> 'on') <> 'boolean' then
    raise exception 'Evento no válido';
  end if;
  insert into duel_events (match_id, author_id, kind, payload)
  values (p_match, auth.uid(), p_kind, coalesce(p_payload, '{}'))
  returning id into eid;
  return eid;
end $$;

-- Abandonar el gestor (RF-101): no se guarda nada y el duelo sigue «por reportar».
create or replace function public.abandon_duel_session(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.my_open_duel(p_match);
  delete from duel_events where match_id = p_match;
  delete from duel_sessions where match_id = p_match;
end $$;

-- Ganador de cada partida en el que coinciden los dos jugadores: la última confirmación
-- de cada uno para esa partida, después de la última anulación de esa partida.
create or replace function public.duel_agreed_games(p_match uuid)
returns table (game int, winner uuid) language sql stable security definer set search_path = public as $$
  with last_cancel as (
    select (payload ->> 'game')::int as game, max(id) as id
    from duel_events where match_id = p_match and kind = 'game_cancel' group by 1
  ), confirms as (
    select distinct on (e.author_id, (e.payload ->> 'game')::int)
           (e.payload ->> 'game')::int as game, e.author_id, (e.payload ->> 'winner')::uuid as winner
    from duel_events e
    left join last_cancel c on c.game = (e.payload ->> 'game')::int
    where e.match_id = p_match and e.kind = 'game_confirm' and e.id > coalesce(c.id, 0)
    order by e.author_id, (e.payload ->> 'game')::int, e.id desc
  )
  select game, min(winner::text)::uuid from confirms
  group by game having count(distinct author_id) = 2 and count(distinct winner) = 1
$$;

-- Guardado automático por acuerdo (RF-107): confirma el duelo y aplica el Elo sin el paso
-- de reportar y confirmar. Si ya quedó confirmado así (el otro móvil llegó antes), no hace nada.
create or replace function public.finish_duel_auto(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  rival uuid;
  me_alias text;
  w1 int;
  w2 int;
  games int;
  counted boolean;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if me not in (m.player1_id, m.player2_id) then raise exception 'No juegas este duelo'; end if;
  if m.status = 'confirmed' and exists (select 1 from duel_sessions where match_id = p_match) then return; end if;
  if m.status <> 'pending' then raise exception 'Este duelo ya tiene resultado'; end if;
  if not exists (select 1 from duel_sessions where match_id = p_match) then
    raise exception 'El gestor de este duelo no está abierto';
  end if;
  if (select count(*) from (
        select distinct on (author_id) author_id, (payload ->> 'on')::boolean as on_
        from duel_events where match_id = p_match and kind = 'autosave'
        order by author_id, id desc) a
      where a.on_ and a.author_id in (m.player1_id, m.player2_id)) <> 2 then
    raise exception 'El guardado automático necesita que lo activéis los dos';
  end if;

  select count(*) filter (where winner = m.player1_id), count(*) filter (where winner = m.player2_id), count(*)
    into w1, w2, games from public.duel_agreed_games(p_match);
  -- Las partidas acordadas tienen que ser seguidas desde la 0.
  if games <> coalesce((select max(game) + 1 from public.duel_agreed_games(p_match)), 0) then
    raise exception 'Falta confirmar el ganador de alguna partida';
  end if;
  perform public.check_duel_score(m.best_of, w1, w2);

  update matches set player1_games = w1, player2_games = w2, status = 'confirmed',
    reported_by = me, reported_at = now(), confirmed_at = now()
  where id = p_match
  returning counts_for_elo into counted;
  perform public.apply_elo(p_match);

  rival := case when me = m.player1_id then m.player2_id else m.player1_id end;
  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  values (rival, 'duel_confirmed', 'Duelo guardado por acuerdo',
          case when counted then 'Lo guardó el gestor de duelo al terminar. El Elo ya está actualizado.'
               else 'Lo guardó el gestor de duelo. No cuenta para el Elo: ya jugasteis los duelos con Elo de esta semana.' end,
          '/duelos/' || m.challenge_id);
end $$;

-- Con un solo móvil (RF-112): reporta como siempre y marca el duelo para que los admins
-- lo vean en su lista de resultados por confirmar.
create or replace function public.report_duel_one_device(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.report_duel(p_match, p_my_games, p_their_games);
  update matches set single_device = true where id = p_match;
end $$;

revoke execute on function public.my_open_duel(uuid), public.duel_agreed_games(uuid) from public, anon, authenticated;
grant execute on function
  public.start_duel_session(uuid, int),
  public.push_duel_event(uuid, text, jsonb),
  public.abandon_duel_session(uuid),
  public.finish_duel_auto(uuid),
  public.report_duel_one_device(uuid, int, int)
  to authenticated;
