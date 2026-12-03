-- Gestor de duelo en las partidas de torneo (RF-110) y resumen del duelo (RF-109) de
-- docs/extension-jugador.html.
--
-- RF-110: las RPC del gestor aceptan también una partida de torneo en juego. Con
-- guardado automático por acuerdo, finish_duel_auto() la confirma como haría
-- confirm_result() (los triggers del top y de avisos saltan igual); con un solo móvil se
-- reporta con report_result() y la confirma el rival o el admin, como siempre.
--
-- RF-109: al terminar, el móvil guarda un resumen (duración, LP de cada partida y turnos)
-- en duel_summaries. Es solo informativo: la interfaz lo muestra únicamente si cuadra con
-- el marcador guardado.

-- ───────────────────────── RF-110 ─────────────────────────

-- Partida (duelo o de torneo en juego) sin resultado en la que juega quien llama.
create or replace function public.my_open_duel(p_match uuid)
returns matches language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_active();
  select * into m from matches where id = p_match;
  if not found or m.player2_id is null or auth.uid() not in (m.player1_id, m.player2_id) then
    raise exception 'No juegas esta partida';
  end if;
  if m.challenge_id is null and not exists (
    select 1 from tournaments t where t.id = m.tournament_id and t.status in ('swiss', 'top_cut')) then
    raise exception 'El torneo de esta partida no está en juego';
  end if;
  if m.status <> 'pending' then raise exception 'Esta partida ya tiene resultado'; end if;
  return m;
end $$;

create or replace function public.finish_duel_auto(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  rival uuid;
  bo int;
  w1 int;
  w2 int;
  games int;
  counted boolean;
begin
  perform public.require_active();
  select * into m from matches where id = p_match;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.challenge_id is not null then
    m := public.lock_duel(p_match);
    bo := m.best_of;
  else
    select * into m from matches where id = p_match for update;
    select t.best_of into bo from tournaments t
      where t.id = m.tournament_id and t.status in ('swiss', 'top_cut');
    if bo is null then raise exception 'El torneo de esta partida no está en juego'; end if;
  end if;
  if me not in (m.player1_id, m.player2_id) or m.player2_id is null then raise exception 'No juegas esta partida'; end if;
  -- El otro móvil llegó antes y ya la guardó así: no hay nada más que hacer.
  if m.status = 'confirmed' and exists (select 1 from duel_sessions where match_id = p_match) then return; end if;
  if m.status <> 'pending' then raise exception 'Esta partida ya tiene resultado'; end if;
  if not exists (select 1 from duel_sessions where match_id = p_match) then
    raise exception 'El gestor de esta partida no está abierto';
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
  if games <> coalesce((select max(game) + 1 from public.duel_agreed_games(p_match)), 0) then
    raise exception 'Falta confirmar el ganador de alguna partida';
  end if;
  perform public.check_duel_score(bo, w1, w2);

  update matches set player1_games = w1, player2_games = w2, status = 'confirmed',
    reported_by = me, reported_at = now(), confirmed_at = now()
  where id = p_match
  returning counts_for_elo into counted;
  perform public.apply_elo(p_match);

  -- En un duelo se avisa al rival; en un torneo, la ronda sigue como con confirm_result().
  if m.challenge_id is not null then
    rival := case when me = m.player1_id then m.player2_id else m.player1_id end;
    insert into notifications (user_id, kind, title, body, url)
    values (rival, 'duel_confirmed', 'Duelo guardado por acuerdo',
            case when counted then 'Lo guardó el gestor de duelo al terminar. El Elo ya está actualizado.'
                 else 'Lo guardó el gestor de duelo. No cuenta para el Elo: ya jugasteis los duelos con Elo de esta semana.' end,
            '/duelos/' || m.challenge_id);
  end if;
end $$;

-- Con un solo móvil (RF-112): reporta como siempre y marca la partida.
create or replace function public.report_duel_one_device(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select challenge_id from matches where id = p_match) is null then
    perform public.report_result(p_match, p_my_games, p_their_games);
  else
    perform public.report_duel(p_match, p_my_games, p_their_games);
  end if;
  update matches set single_device = true where id = p_match;
end $$;

-- ───────────────────────── RF-109 ─────────────────────────

create table public.duel_summaries (
  match_id uuid primary key references public.matches (id) on delete cascade,
  summary jsonb not null check (jsonb_typeof(summary) = 'object' and pg_column_size(summary) < 32768),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.duel_summaries enable row level security;
-- Se ve si se ve la partida (la subconsulta aplica la RLS de matches).
create policy "ver resumen si ves la partida" on public.duel_summaries for select to authenticated
  using (exists (select 1 from public.matches m where m.id = match_id));

-- Guarda el resumen al terminar. Mientras la partida no tiene resultado se puede
-- reescribir (un intento anterior que no llegó a guardarse); después, el primero se queda.
create or replace function public.save_duel_summary(p_match uuid, p_summary jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_active();
  -- Bloqueada: si la partida se confirma a la vez, se espera y se ve ya con resultado.
  select * into m from matches where id = p_match for update;
  if not found or auth.uid() not in (m.player1_id, m.player2_id) then raise exception 'No juegas esta partida'; end if;
  if m.status = 'disputed' then raise exception 'Esta partida está en disputa'; end if;
  if p_summary is null or jsonb_typeof(p_summary) <> 'object' or (p_summary ->> 'v') is distinct from '1'
     or jsonb_typeof(p_summary -> 'games') <> 'array' then
    raise exception 'Resumen no válido';
  end if;
  if pg_column_size(p_summary) >= 32768 then raise exception 'El resumen es demasiado grande'; end if;
  insert into duel_summaries (match_id, summary, created_by) values (p_match, p_summary, auth.uid())
  on conflict (match_id) do update set summary = excluded.summary, created_by = excluded.created_by, created_at = now()
    where m.status = 'pending';
end $$;

grant execute on function public.save_duel_summary(uuid, jsonb) to authenticated;
