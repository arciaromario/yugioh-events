-- Yu-Gi-Oh Events: esquema inicial del MVP.
-- Reglas críticas (cupo, quién confirma, Elo) viven en funciones SECURITY DEFINER (RNF-04).

-- ───────────────────────── Tipos ─────────────────────────
create type public.user_role as enum ('player', 'admin');
create type public.tournament_status as enum
  ('draft', 'published', 'registration_closed', 'swiss', 'top_cut', 'finished', 'cancelled');
create type public.registration_status as enum ('confirmed', 'waitlist', 'dropped', 'disqualified');
create type public.round_phase as enum ('swiss', 'top');
create type public.match_status as enum ('pending', 'reported', 'confirmed', 'disputed');

-- ───────────────────────── Configuración ─────────────────────────
create table public.app_settings (
  id smallint primary key default 1 check (id = 1),
  elo_initial int not null default 1500,
  k_base int not null default 32,
  k_provisional int not null default 40,
  provisional_games int not null default 10,
  ranking_min_matches int not null default 5,
  confirm_timeout_minutes int not null default 15,
  game_formats text[] not null default array['Avanzado (TCG)', 'OCG', 'Edison', 'Goat', 'Casual']
);
insert into public.app_settings default values;

-- ───────────────────────── Perfiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  alias text not null unique check (char_length(alias) between 2 and 24),
  display_name text,
  avatar_url text,
  bio text check (char_length(bio) <= 280),
  favorite_deck text,
  role public.user_role not null default 'player',
  is_active boolean not null default true,
  elo int not null default 1500,
  peak_elo int not null default 1500,
  matches_played int not null default 0,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

-- Crea el perfil al registrarse (RF-01, RF-05). Alias desde metadata o desde el email.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text := coalesce(nullif(new.raw_user_meta_data ->> 'alias', ''), split_part(new.email, '@', 1));
  candidate text := left(regexp_replace(base, '[^a-zA-Z0-9_]', '', 'g'), 20);
begin
  if char_length(candidate) < 2 then candidate := 'duelista'; end if;
  while exists (select 1 from profiles where alias = candidate) loop
    candidate := left(candidate, 16) || floor(random() * 9000 + 1000)::int;
  end loop;
  insert into profiles (id, alias, elo, peak_elo)
  values (new.id, candidate, (select elo_initial from app_settings), (select elo_initial from app_settings));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Un jugador no puede cambiarse el rol, el estado ni el Elo (RF-05).
create or replace function public.protect_profile_fields()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    new.role := old.role;
    new.is_active := old.is_active;
    new.elo := old.elo;
    new.peak_elo := old.peak_elo;
    new.matches_played := old.matches_played;
  end if;
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ───────────────────────── Temporadas ─────────────────────────
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on)
);

create table public.season_ratings (
  season_id uuid not null references public.seasons (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  elo int not null default 1500,
  matches_played int not null default 0,
  primary key (season_id, player_id)
);

-- ───────────────────────── Torneos ─────────────────────────
create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_at timestamptz not null,
  location text,
  game_format text not null,
  best_of smallint not null default 3 check (best_of in (1, 3)),
  capacity int not null check (capacity between 4 and 64),
  registration_deadline timestamptz not null,
  description text,
  status public.tournament_status not null default 'draft',
  swiss_rounds int check (swiss_rounds between 1 and 10),
  top_cut int check (top_cut in (0, 2, 4, 8, 16)),
  current_round int not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.registrations (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  status public.registration_status not null default 'confirmed',
  deck_name text,
  final_position int,
  created_at timestamptz not null default now(),
  primary key (tournament_id, player_id)
);
create index on public.registrations (tournament_id, status, created_at);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  number int not null,
  phase public.round_phase not null,
  created_at timestamptz not null default now(),
  unique (tournament_id, number)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds (id) on delete cascade,
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  table_number int not null,
  player1_id uuid not null references public.profiles (id),
  player2_id uuid references public.profiles (id), -- null = bye
  player1_games smallint check (player1_games between 0 and 3),
  player2_games smallint check (player2_games between 0 and 3),
  status public.match_status not null default 'pending',
  reported_by uuid references public.profiles (id),
  reported_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  check (player2_id is null or player2_id <> player1_id)
);
create index on public.matches (tournament_id);
create index on public.matches (player1_id);
create index on public.matches (player2_id);

create table public.elo_history (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  elo_before int not null,
  elo_after int not null,
  delta int generated always as (elo_after - elo_before) stored,
  created_at timestamptz not null default now(),
  unique (match_id, player_id)
);
create index on public.elo_history (player_id, created_at);

-- ───────────────────────── Reserva de puestos (RF-22..24, RNF-06) ─────────────────────────
create or replace function public.reserve_spot(p_tournament uuid, p_deck text default null)
returns public.registration_status
language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  taken int;
  result registration_status;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and is_active) then
    raise exception 'Tu cuenta está desactivada';
  end if;

  -- Bloquea el torneo: dos reservas simultáneas no pueden quedarse el último puesto.
  select * into t from tournaments where id = p_tournament for update;
  if not found then raise exception 'Torneo no encontrado'; end if;
  if t.status <> 'published' or now() > t.registration_deadline then
    raise exception 'Las inscripciones no están abiertas';
  end if;
  if exists (select 1 from registrations where tournament_id = p_tournament and player_id = auth.uid()) then
    raise exception 'Ya tienes un puesto en este torneo';
  end if;

  select count(*) into taken from registrations
    where tournament_id = p_tournament and status = 'confirmed';
  result := case when taken < t.capacity then 'confirmed' else 'waitlist' end;

  insert into registrations (tournament_id, player_id, status, deck_name)
  values (p_tournament, auth.uid(), result, p_deck);
  return result;
end $$;

create or replace function public.release_spot(p_tournament uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  t tournaments;
  was registration_status;
  next_player uuid;
begin
  select * into t from tournaments where id = p_tournament for update;
  if t.status <> 'published' then raise exception 'Ya no puedes liberar tu puesto'; end if;

  delete from registrations where tournament_id = p_tournament and player_id = auth.uid()
    returning status into was;
  if was is null then raise exception 'No tienes puesto en este torneo'; end if;

  -- Entra el primero de la lista de espera.
  if was = 'confirmed' then
    select player_id into next_player from registrations
      where tournament_id = p_tournament and status = 'waitlist'
      order by created_at limit 1;
    if next_player is not null then
      update registrations set status = 'confirmed'
        where tournament_id = p_tournament and player_id = next_player;
    end if;
  end if;
end $$;

-- ───────────────────────── Resultados y Elo (RF-28..30, RF-35) ─────────────────────────
create or replace function public.report_result(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  phase round_phase;
  bo smallint;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if auth.uid() not in (m.player1_id, m.player2_id) then raise exception 'No juegas esta partida'; end if;
  if m.status not in ('pending', 'reported') then raise exception 'La partida ya está cerrada'; end if;

  select r.phase, t.best_of into phase, bo
    from rounds r join tournaments t on t.id = r.tournament_id where r.id = m.round_id;
  if p_my_games < 0 or p_their_games < 0 or greatest(p_my_games, p_their_games) > (bo + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', bo;
  end if;
  if phase = 'top' and p_my_games = p_their_games then
    raise exception 'En el top no hay empates';
  end if;

  update matches set
    player1_games = case when auth.uid() = m.player1_id then p_my_games else p_their_games end,
    player2_games = case when auth.uid() = m.player1_id then p_their_games else p_my_games end,
    status = 'reported', reported_by = auth.uid(), reported_at = now()
  where id = p_match;
end $$;

create or replace function public.apply_elo(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  s app_settings;
  a profiles;
  b profiles;
  exp_a float8;
  score_a float8;
  k_a int;
  k_b int;
  new_a int;
  new_b int;
begin
  select * into m from matches where id = p_match;
  if m.player2_id is null or m.status <> 'confirmed' then return; end if; -- los byes no cuentan
  if exists (select 1 from elo_history where match_id = p_match) then return; end if;

  select * into s from app_settings;
  select * into a from profiles where id = m.player1_id for update;
  select * into b from profiles where id = m.player2_id for update;

  score_a := case when m.player1_games > m.player2_games then 1
                  when m.player1_games < m.player2_games then 0 else 0.5 end;
  exp_a := 1 / (1 + power(10, (b.elo - a.elo) / 400.0));
  k_a := case when a.matches_played < s.provisional_games then s.k_provisional else s.k_base end;
  k_b := case when b.matches_played < s.provisional_games then s.k_provisional else s.k_base end;
  new_a := a.elo + round(k_a * (score_a - exp_a));
  new_b := b.elo + round(k_b * ((1 - score_a) - (1 - exp_a)));

  update profiles set elo = new_a, peak_elo = greatest(peak_elo, new_a), matches_played = matches_played + 1
    where id = a.id;
  update profiles set elo = new_b, peak_elo = greatest(peak_elo, new_b), matches_played = matches_played + 1
    where id = b.id;
  insert into elo_history (match_id, player_id, elo_before, elo_after) values
    (p_match, a.id, a.elo, new_a), (p_match, b.id, b.elo, new_b);
end $$;
revoke execute on function public.apply_elo(uuid) from public, anon, authenticated;

create or replace function public.confirm_result(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.status <> 'reported' then raise exception 'No hay resultado pendiente de confirmar'; end if;
  -- Confirma el rival de quien reportó; el admin puede validar cualquier resultado.
  if not (public.is_admin()
          or (auth.uid() in (m.player1_id, m.player2_id) and auth.uid() <> m.reported_by)) then
    raise exception 'Solo tu rival puede confirmar este resultado';
  end if;
  update matches set status = 'confirmed', confirmed_at = now() where id = p_match;
  perform public.apply_elo(p_match);
end $$;

create or replace function public.dispute_result(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'reported' or auth.uid() not in (m.player1_id, m.player2_id) or auth.uid() = m.reported_by then
    raise exception 'No puedes disputar esta partida';
  end if;
  update matches set status = 'disputed' where id = p_match;
end $$;

-- ───────────────────────── Vista de ranking (RF-37) ─────────────────────────
create or replace view public.ranking with (security_invoker = true) as
select
  p.id, p.alias, p.avatar_url, p.elo, p.peak_elo, p.matches_played,
  rank() over (order by p.elo desc) as position,
  (select count(*) from matches m
     where m.status = 'confirmed' and m.player2_id is not null
       and ((m.player1_id = p.id and m.player1_games > m.player2_games)
         or (m.player2_id = p.id and m.player2_games > m.player1_games))) as wins,
  (select count(*) from registrations r where r.player_id = p.id and r.final_position = 1) as titles
from profiles p
where p.is_active and p.matches_played >= (select ranking_min_matches from app_settings);

-- ───────────────────────── RLS ─────────────────────────
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.season_ratings enable row level security;
alter table public.tournaments enable row level security;
alter table public.registrations enable row level security;
alter table public.rounds enable row level security;
alter table public.matches enable row level security;
alter table public.elo_history enable row level security;

-- Lectura: cualquier usuario con sesión (grupo de amigos). Los borradores solo los ve el admin.
create policy "leer ajustes" on public.app_settings for select to authenticated using (true);
create policy "leer perfiles" on public.profiles for select to authenticated using (true);
create policy "leer temporadas" on public.seasons for select to authenticated using (true);
create policy "leer elo temporada" on public.season_ratings for select to authenticated using (true);
create policy "leer torneos" on public.tournaments for select to authenticated
  using (status <> 'draft' or public.is_admin());
create policy "leer inscripciones" on public.registrations for select to authenticated using (true);
create policy "leer rondas" on public.rounds for select to authenticated using (true);
create policy "leer partidas" on public.matches for select to authenticated using (true);
create policy "leer historial elo" on public.elo_history for select to authenticated using (true);

-- Escritura del jugador: solo su propio perfil. Reservas y resultados van por funciones.
create policy "editar mi perfil" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Escritura del admin.
create policy "admin ajustes" on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin temporadas" on public.seasons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin torneos" on public.tournaments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin inscripciones" on public.registrations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin rondas" on public.rounds for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin partidas" on public.matches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Tiempo real para partidas, inscripciones y torneos (RNF-05).
alter publication supabase_realtime add table public.matches, public.registrations, public.tournaments;
