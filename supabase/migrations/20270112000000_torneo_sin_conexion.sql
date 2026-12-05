-- RF-166 a RF-169: gestionar un torneo sin conexión. Quien lo gestiona lo «bloquea» para su
-- teléfono (take_tournament_offline); mientras tanto nadie más puede cambiar el torneo, sus
-- rondas, partidas ni inscripciones. Sus acciones se guardan en el teléfono y, al volver la
-- conexión, se envían una a una a apply_offline_op, que llama a las mismas funciones de
-- siempre (create_round, admin_set_result…). Cada operación lleva un id generado en el
-- teléfono: si se reenvía por un corte, no se aplica dos veces.

alter table public.tournaments
  add column offline_by uuid references public.profiles(id) on delete set null,
  add column offline_since timestamptz;

create table public.offline_ops (
  id uuid primary key,
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  payload jsonb not null,
  done_offline_at timestamptz,
  applied_at timestamptz not null default now()
);
create index offline_ops_tournament on public.offline_ops (tournament_id);
-- Solo se escribe y lee desde las funciones de abajo.
alter table public.offline_ops enable row level security;

-- Nadie salvo quien tiene el candado cambia el torneo mientras está sin conexión. Los
-- procesos del sistema (pg_cron, sin sesión) sí pueden: ninguno toca un torneo empezado.
create or replace function private.guard_offline_lock()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tid uuid;
  holder uuid;
  who text;
begin
  if tg_table_name = 'tournaments' then
    holder := old.offline_by;
    -- Poner o quitar el candado lo controlan take/release_tournament_offline.
    if (to_jsonb(new) - 'offline_by' - 'offline_since') = (to_jsonb(old) - 'offline_by' - 'offline_since') then
      return new;
    end if;
  else
    tid := case when tg_op = 'DELETE' then old.tournament_id else new.tournament_id end;
    if tid is null then return case when tg_op = 'DELETE' then old else new end; end if;
    select offline_by into holder from tournaments where id = tid;
  end if;
  if holder is null or auth.uid() is null or auth.uid() = holder then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select alias into who from profiles where id = holder;
  raise exception '% gestiona este torneo sin conexión. Podrás hacer cambios cuando sincronice.', coalesce(who, 'El organizador');
end $$;

create trigger tournaments_offline_lock before update on public.tournaments
  for each row execute function private.guard_offline_lock();
create trigger rounds_offline_lock before insert or update or delete on public.rounds
  for each row execute function private.guard_offline_lock();
create trigger matches_offline_lock before insert or update or delete on public.matches
  for each row execute function private.guard_offline_lock();
create trigger registrations_offline_lock before insert or update or delete on public.registrations
  for each row execute function private.guard_offline_lock();

-- Sin conexión, quien tiene el candado confirma también sus propias partidas (no hay otro
-- organizador ni rival conectado que pueda hacerlo). apply_offline_op lo activa solo para
-- esa operación y lo deja en la bitácora; el rival recibe el aviso del resultado.
create or replace function public.can_decide_match(p_match uuid)
returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match;
  if not found or not public.can_manage_tournament(m.tournament_id) then return false; end if;
  if auth.uid() is distinct from m.player1_id and auth.uid() is distinct from m.player2_id then return true; end if;
  if current_setting('yugioh.offline_decider', true) = auth.uid()::text
     and exists (select 1 from tournaments t where t.id = m.tournament_id and t.offline_by = auth.uid()) then
    return true;
  end if;
  if not public.is_admin() then return false; end if;
  return not exists (
    select 1 from profiles p
    where p.is_active and p.id <> m.player1_id and p.id is distinct from m.player2_id
      and (p.role = 'admin'
           or (p.role = 'organizer' and exists (
                 select 1 from tournament_staff s where s.tournament_id = m.tournament_id and s.user_id = p.id))));
end $$;

-- Empezar a gestionar sin conexión (o renovar el candado propio).
create or replace function public.take_tournament_offline(p_tournament uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  who text;
begin
  perform public.require_tournament_manager(p_tournament);
  select * into t from tournaments where id = p_tournament for update;
  if t.status not in ('registration_closed', 'swiss', 'top_cut') then
    raise exception 'Solo se gestiona sin conexión un torneo con las inscripciones cerradas o en curso';
  end if;
  if t.offline_by is not null and t.offline_by <> auth.uid() then
    select alias into who from profiles where id = t.offline_by;
    raise exception '% ya gestiona este torneo sin conexión', coalesce(who, 'Otro organizador');
  end if;
  if t.offline_by is null then
    update tournaments set offline_by = auth.uid(), offline_since = now() where id = p_tournament;
    perform public.log_action('tournament', p_tournament, 'offline.started', '{}'::jsonb);
  end if;
end $$;

-- Terminar el modo sin conexión. Lo hace quien tiene el candado al sincronizar; un admin
-- puede quitarlo si el teléfono se perdió (lo que no se sincronizó, se pierde).
create or replace function public.release_tournament_offline(p_tournament uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
begin
  select * into t from tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if t.offline_by is null then return; end if;
  if t.offline_by is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Solo quien lo gestiona sin conexión o un admin puede terminar el modo sin conexión';
  end if;
  update tournaments set offline_by = null, offline_since = null where id = p_tournament;
  perform public.log_action('tournament', p_tournament,
    case when t.offline_by = auth.uid() then 'offline.ended' else 'offline.forced_end' end,
    jsonb_build_object('since', t.offline_since,
      'ops', (select count(*) from offline_ops where tournament_id = p_tournament and applied_at >= t.offline_since)));
end $$;

-- Aplica una operación hecha sin conexión. Devuelve 'applied' o 'duplicate' (ya aplicada).
create or replace function public.apply_offline_op(p_id uuid, p_tournament uuid, p_op jsonb, p_done_at timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
  holder uuid;
  v_kind text := p_op ->> 'kind';
  m matches;
  own boolean;
  g1 int;
  g2 int;
begin
  if auth.uid() is null then raise exception 'Sesión caducada. Vuelve a entrar.'; end if;
  if exists (select 1 from offline_ops where id = p_id) then return 'duplicate'; end if;
  select offline_by into holder from tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if holder is distinct from auth.uid() then
    raise exception 'Ya no gestionas este torneo sin conexión: un admin terminó el modo sin conexión';
  end if;

  case v_kind
    when 'round' then
      perform public.create_round(p_tournament, (p_op ->> 'number')::int, p_op -> 'pairings');
    when 'repair' then
      perform public.repair_round(p_tournament, p_op -> 'pairings');
    when 'drop' then
      perform public.drop_player(p_tournament, (p_op ->> 'player')::uuid, (p_op ->> 'disqualify')::boolean);
    when 'close_swiss' then
      perform public.close_swiss(p_tournament, p_op -> 'ranking', p_op -> 'pairings');
    when 'result' then
      g1 := (p_op ->> 'p1Games')::int;
      g2 := (p_op ->> 'p2Games')::int;
      select x.* into m from matches x join rounds r on r.id = x.round_id
        where r.tournament_id = p_tournament and r.number = (p_op ->> 'round')::int and x.table_number = (p_op ->> 'table')::int;
      if not found then
        raise exception 'No existe la partida de la ronda %, mesa %', p_op ->> 'round', p_op ->> 'table';
      end if;
      if m.player1_id is distinct from (p_op ->> 'p1')::uuid then
        raise exception 'La partida de la ronda %, mesa %, no es la que se jugó sin conexión', p_op ->> 'round', p_op ->> 'table';
      end if;
      own := auth.uid() in (m.player1_id, m.player2_id);
      if own then perform set_config('yugioh.offline_decider', auth.uid()::text, true); end if;
      if m.status = 'confirmed' then
        perform public.correct_result(m.id, g1, g2);
      else
        perform public.admin_set_result(m.id, g1, g2);
      end if;
      if own then
        perform set_config('yugioh.offline_decider', '', true);
        perform public.log_action('tournament', p_tournament, 'match.own_offline',
          jsonb_build_object('match', m.id, 'result', jsonb_build_array(g1, g2)));
      end if;
    else
      raise exception 'Operación sin conexión desconocida: %', v_kind;
  end case;

  insert into offline_ops (id, tournament_id, user_id, kind, payload, done_offline_at)
  values (p_id, p_tournament, auth.uid(), v_kind, p_op, p_done_at);
  return 'applied';
end $$;

revoke execute on function public.take_tournament_offline(uuid) from public, anon;
revoke execute on function public.release_tournament_offline(uuid) from public, anon;
revoke execute on function public.apply_offline_op(uuid, uuid, jsonb, timestamptz) from public, anon;
grant execute on function public.take_tournament_offline(uuid) to authenticated;
grant execute on function public.release_tournament_offline(uuid) to authenticated;
grant execute on function public.apply_offline_op(uuid, uuid, jsonb, timestamptz) to authenticated;
