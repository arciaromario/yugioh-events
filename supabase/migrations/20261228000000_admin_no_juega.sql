-- El admin no juega (RF-113, RF-114): solo administra la plataforma y arregla torneos.
--
-- · Una cuenta admin no se inscribe, no reta ni es retada, no juega partidas (de torneo
--   ni duelos) y no tiene decks. Se comprueba con triggers en las tablas, para cubrir
--   todas las funciones que escriben en ellas.
-- · Solo se hace admin a una cuenta sin historial de juego: quien ya juega sigue jugando
--   y el admin es una cuenta aparte.
-- · Crear torneos, ser su dueño o co-organizador es cosa de organizadores. El admin sigue
--   pudiendo entrar en la gestión de cualquier torneo para arreglarlo (can_manage_tournament).
-- · admin_record_invite deja en la bitácora las cuentas creadas por invitación.

-- ───────────────────────── El admin no juega ─────────────────────────
create or replace function public.is_admin_account(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_user and role = 'admin');
$$;

create or replace function public.guard_admin_not_player()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'registrations' then
    if public.is_admin_account(new.player_id) then
      raise exception 'Un admin no juega: no se puede inscribir en torneos';
    end if;
  elsif tg_table_name = 'challenges' then
    if public.is_admin_account(new.from_id) or (new.to_id is not null and public.is_admin_account(new.to_id)) then
      raise exception 'Un admin no juega: no puede retar ni ser retado';
    end if;
  elsif tg_table_name = 'matches' then
    if public.is_admin_account(new.player1_id) or (new.player2_id is not null and public.is_admin_account(new.player2_id)) then
      raise exception 'Un admin no juega partidas';
    end if;
  elsif tg_table_name = 'decks' then
    if public.is_admin_account(new.owner_id) then
      raise exception 'Un admin no juega: no tiene decks';
    end if;
  end if;
  return new;
end $$;

-- Solo al inscribirse (reserve_spot y admin_add_registration insertan, aunque haya fila
-- previa): una inscripción antigua que sube de la lista de espera no bloquea a nadie.
create trigger registrations_admin_no_juega before insert on public.registrations
  for each row execute function public.guard_admin_not_player();
create trigger challenges_admin_no_juega before insert or update of from_id, to_id on public.challenges
  for each row execute function public.guard_admin_not_player();
create trigger matches_admin_no_juega before insert or update of player1_id, player2_id on public.matches
  for each row execute function public.guard_admin_not_player();
create trigger decks_admin_no_juega before insert or update of owner_id on public.decks
  for each row execute function public.guard_admin_not_player();

-- ¿Ha jugado alguna vez? Inscripciones, partidas, retos, decks o torneos que organiza.
create or replace function public.has_player_history(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from registrations where player_id = p_user)
      or exists (select 1 from matches where p_user in (player1_id, player2_id))
      or exists (select 1 from challenges where p_user in (from_id, to_id))
      or exists (select 1 from decks where owner_id = p_user)
      or exists (select 1 from tournament_staff where user_id = p_user);
$$;

-- Rol: solo se hace admin a una cuenta sin historial de juego (RF-114).
create or replace function public.admin_set_role(p_user uuid, p_role user_role)
returns void language plpgsql security definer set search_path = public as $$
declare old_role user_role;
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'No puedes cambiar tu propio rol'; end if;
  select role into old_role from profiles where id = p_user for update;
  if not found then raise exception 'Usuario no encontrado'; end if;
  if old_role = p_role then return; end if;
  if old_role = 'admin' and not exists (
       select 1 from profiles where role = 'admin' and is_active and id <> p_user) then
    raise exception 'Tiene que quedar al menos un admin activo';
  end if;
  if p_role = 'admin' and public.has_player_history(p_user) then
    raise exception 'Esta cuenta ya juega u organiza: un admin no juega, así que crea una cuenta de admin aparte';
  end if;
  update profiles set role = p_role where id = p_user;
  perform public.log_action('platform', null, 'user.role',
    jsonb_build_object('user', p_user, 'from', old_role, 'to', p_role));
end $$;

-- ───────────────────────── Torneos: solo organizadores ─────────────────────────
-- Organizador con la cuenta activa (el admin ya no cuenta como organizador).
create or replace function public.is_organizer()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'organizer' and is_active);
$$;

create or replace function public.create_tournament(
  p_name text, p_starts_at timestamptz, p_location text, p_game_format text, p_best_of int,
  p_capacity int, p_deadline timestamptz, p_description text, p_publish boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  perform public.require_active();
  if not public.is_organizer() then raise exception 'Solo los organizadores pueden crear torneos'; end if;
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

create or replace function public.add_tournament_co(p_tournament uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_tournament_owner(p_tournament);
  if not exists (select 1 from profiles where id = p_user and is_active and role = 'organizer') then
    raise exception 'Solo se puede añadir a alguien con rol de organizador';
  end if;
  if exists (select 1 from tournament_staff where tournament_id = p_tournament and user_id = p_user) then
    raise exception 'Ya organiza este torneo';
  end if;
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (p_tournament, p_user, 'co', auth.uid());
  perform public.log_action('tournament', p_tournament, 'staff.added', jsonb_build_object('user', p_user));
end $$;

create or replace function public.transfer_tournament(p_tournament uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare old_owner uuid;
begin
  perform public.require_admin();
  if not exists (select 1 from tournaments where id = p_tournament) then raise exception 'Torneo no encontrado'; end if;
  if not exists (select 1 from profiles where id = p_user and is_active and role = 'organizer') then
    raise exception 'El nuevo dueño debe tener rol de organizador y la cuenta activa';
  end if;
  select user_id into old_owner from tournament_staff where tournament_id = p_tournament and kind = 'owner';
  if old_owner = p_user then raise exception 'Ya es el dueño de este torneo'; end if;
  update tournament_staff set kind = 'co' where tournament_id = p_tournament and kind = 'owner';
  insert into tournament_staff (tournament_id, user_id, kind, added_by) values (p_tournament, p_user, 'owner', auth.uid())
    on conflict (tournament_id, user_id) do update set kind = 'owner', added_by = excluded.added_by;
  perform public.log_action('platform', p_tournament, 'tournament.transferred',
    jsonb_build_object('from', old_owner, 'to', p_user));
end $$;

-- ───────────────────────── Disputas de duelos ─────────────────────────
-- El admin ya no entra en la app de jugadores: su aviso lleva a Administración.
create or replace function public.dispute_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me uuid := auth.uid();
  me_alias text;
begin
  perform public.require_active();
  m := public.lock_duel(p_match);
  if m.status <> 'reported' or me not in (m.player1_id, m.player2_id) or me = m.reported_by then
    raise exception 'No puedes disputar este duelo';
  end if;
  update matches set status = 'disputed' where id = p_match;

  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  values (m.reported_by, 'duel_disputed', format('%s disputó el resultado', me_alias),
          'Un admin decidirá el resultado.', '/duelos/' || m.challenge_id);
  insert into notifications (user_id, kind, title, body, url)
  select id, 'duel_disputed', 'Duelo en disputa', 'Decide el resultado o anula el duelo.',
         '/admin/duelos/' || m.challenge_id
  from profiles where role = 'admin' and is_active;
end $$;

-- ───────────────────────── Invitaciones (RF-113) ─────────────────────────
-- El servidor crea la cuenta con la clave de servicio (Auth no pasa por Postgres) y
-- luego el admin deja constancia aquí. Solo vale para cuentas creadas hace un momento.
create or replace function public.admin_record_invite(p_user uuid, p_role user_role)
returns void language plpgsql security definer set search_path = public as $$
declare u auth.users;
begin
  perform public.require_admin();
  select * into u from auth.users where id = p_user;
  if not found then raise exception 'Usuario no encontrado'; end if;
  if u.created_at < now() - interval '10 minutes' then raise exception 'Esa cuenta no es una invitación reciente'; end if;
  perform public.log_action('platform', null, 'user.invited',
    jsonb_build_object('user', p_user, 'email', u.email, 'role', p_role));
end $$;

-- ───────────────────────── Permisos ─────────────────────────
revoke execute on function public.guard_admin_not_player() from public, anon, authenticated;
revoke execute on function public.is_admin_account(uuid) from public, anon;
revoke execute on function public.has_player_history(uuid) from public, anon, authenticated;
revoke execute on function public.admin_record_invite(uuid, user_role) from public, anon;
grant execute on function public.admin_record_invite(uuid, user_role) to authenticated;
grant execute on function public.is_admin_account(uuid) to authenticated;
