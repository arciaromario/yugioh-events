-- Reto abierto (RF-85 de docs/extension-jugador.html): «Busco duelo» con formato y franja
-- de Elo opcional. No tiene rival: el primero que lo acepta (y entra en la franja) se
-- convierte en el rival y empieza el duelo como un reto normal aceptado. Caduca al final
-- del día (la app calcula esa hora en su zona horaria y la manda; aquí solo se acota).
-- Al publicarlo se avisa a los jugadores activos que entran en la franja.

alter table public.challenges
  alter column to_id drop not null,
  add column open boolean not null default false,
  add column elo_min int check (elo_min between 0 and 5000),
  add column elo_max int check (elo_max between 0 and 5000),
  add constraint challenges_open_or_rival check (open or to_id is not null),
  add constraint challenges_elo_range check (elo_min is null or elo_max is null or elo_min <= elo_max);

create index challenges_open on public.challenges (status) where open and to_id is null;

-- Los retos abiertos sin rival los ve cualquiera; el resto, como antes.
drop policy "ver mis retos" on public.challenges;
create policy "ver mis retos" on public.challenges for select to authenticated
  using ((select auth.uid()) in (from_id, to_id) or public.is_admin()
         or (open and to_id is null and status = 'pending')
         or exists (select 1 from public.matches m where m.challenge_id = challenges.id and m.status = 'confirmed'));

create or replace function public.send_open_challenge(
  p_best_of int, p_expires_at timestamptz, p_elo_min int default null, p_elo_max int default null,
  p_message text default null, p_deck uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  me_alias text;
  s app_settings;
  msg text := nullif(btrim(p_message), '');
  cid uuid;
begin
  perform public.require_active();
  if p_best_of is null or p_best_of not in (1, 3) then raise exception 'El formato tiene que ser Bo1 o Bo3'; end if;
  if char_length(msg) > 200 then raise exception 'El mensaje no puede pasar de 200 caracteres'; end if;
  if p_elo_min is not null and p_elo_max is not null and p_elo_min > p_elo_max then
    raise exception 'El Elo mínimo no puede ser mayor que el máximo';
  end if;
  if p_expires_at is null or p_expires_at <= now() + interval '5 minutes' or p_expires_at > now() + interval '24 hours' then
    raise exception 'El reto abierto tiene que durar entre 5 minutos y 24 horas';
  end if;
  if p_deck is not null and not exists (select 1 from decks where id = p_deck and owner_id = me) then
    raise exception 'Ese deck no es tuyo';
  end if;

  select * into s from app_settings;
  perform pg_advisory_xact_lock(hashtext('challenges:' || me::text));
  if exists (select 1 from challenges where from_id = me and open and to_id is null and status = 'pending' and expires_at > now()) then
    raise exception 'Ya tienes un reto abierto publicado: retíralo para publicar otro';
  end if;
  if (select count(*) from challenges where from_id = me and status = 'pending' and expires_at > now())
     >= s.max_pending_challenges then
    raise exception 'Ya tienes % retos sin respuesta. Espera a que respondan o cancela alguno', s.max_pending_challenges;
  end if;

  insert into challenges (from_id, to_id, open, elo_min, elo_max, best_of, message, deck_id, expires_at)
  values (me, null, true, p_elo_min, p_elo_max, p_best_of, msg, p_deck, p_expires_at)
  returning id into cid;

  select alias into me_alias from profiles where id = me;
  insert into notifications (user_id, kind, title, body, url)
  select p.id, 'open_challenge', format('%s busca duelo', me_alias),
         format('Bo%s%s. El primero que lo acepte juega.', p_best_of, coalesce(' · «' || msg || '»', '')),
         '/duelos/' || cid
  from profiles p
  where p.is_active and p.id <> me
    and (p_elo_min is null or p.elo >= p_elo_min) and (p_elo_max is null or p.elo <= p_elo_max);
  return cid;
end $$;

-- Aceptar un reto abierto: quien acepta pasa a ser el rival y empieza el duelo.
create or replace function public.accept_open_challenge(p_challenge uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c challenges;
  me uuid := auth.uid();
  my_elo int;
  me_alias text;
begin
  perform public.require_active();
  select * into c from challenges where id = p_challenge for update;
  if not found or not c.open then raise exception 'Reto no encontrado'; end if;
  if c.to_id is not null or c.status <> 'pending' then raise exception 'Alguien se te adelantó: este reto ya tiene rival'; end if;
  if c.expires_at <= now() then raise exception 'El reto ha caducado'; end if;
  if c.from_id = me then raise exception 'No puedes aceptar tu propio reto'; end if;
  select elo, alias into my_elo, me_alias from profiles where id = me;
  if (c.elo_min is not null and my_elo < c.elo_min) or (c.elo_max is not null and my_elo > c.elo_max) then
    raise exception 'Tu Elo (%) está fuera de la franja de este reto', my_elo;
  end if;
  if not exists (select 1 from profiles where id = c.from_id and is_active) then
    raise exception 'Quien publicó el reto ya no tiene la cuenta activa';
  end if;
  perform pg_advisory_xact_lock(hashtext('challenge-pair:' || least(me, c.from_id)::text || greatest(me, c.from_id)::text));
  if exists (
    select 1 from challenges x left join matches m on m.challenge_id = x.id
    where x.id <> c.id
      and ((x.from_id = me and x.to_id = c.from_id) or (x.from_id = c.from_id and x.to_id = me))
      and ((x.status = 'pending' and x.expires_at > now()) or (x.status = 'accepted' and m.status <> 'confirmed'))
  ) then
    raise exception 'Ya tienes un reto o un duelo sin terminar con quien lo publicó';
  end if;

  update challenges set to_id = me, status = 'accepted', responded_at = now() where id = c.id;
  insert into matches (player1_id, player2_id, challenge_id, best_of) values (c.from_id, me, c.id, c.best_of);
  insert into notifications (user_id, kind, title, body, url)
  values (c.from_id, 'challenge_accepted', format('%s aceptó tu reto abierto', me_alias),
          'Cuando terminéis, uno de los dos pone el resultado y el otro lo confirma.', '/duelos/' || c.id);
  return c.id;
end $$;

-- Un reto abierto no se responde con respond_challenge (no tiene rival): «is distinct
-- from» para que un to_id null no se cuele como «es para ti».
create or replace function public.respond_challenge(p_challenge uuid, p_accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  c challenges;
  me_alias text;
begin
  perform public.require_active();
  select * into c from challenges where id = p_challenge for update;
  if not found or c.to_id is distinct from auth.uid() then raise exception 'Este reto no es para ti'; end if;
  if c.status <> 'pending' then raise exception 'Este reto ya no está pendiente'; end if;
  if c.expires_at <= now() then raise exception 'El reto ha caducado'; end if;
  select alias into me_alias from profiles where id = c.to_id;

  if p_accept then
    if not exists (select 1 from profiles where id = c.from_id and is_active) then
      raise exception 'Quien te retó ya no tiene la cuenta activa';
    end if;
    insert into matches (player1_id, player2_id, challenge_id, best_of)
    values (c.from_id, c.to_id, c.id, c.best_of);
    update challenges set status = 'accepted', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (c.from_id, 'challenge_accepted', format('%s aceptó tu reto', me_alias),
            'Cuando terminéis, uno de los dos pone el resultado y el otro lo confirma.', '/duelos/' || c.id);
  else
    update challenges set status = 'declined', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (c.from_id, 'challenge_declined', format('%s rechazó tu reto', me_alias), null, '/duelos/' || c.id);
  end if;
  return c.id;
end $$;

-- Igual que antes, pero retirar un reto abierto sin rival no avisa a nadie.
create or replace function public.cancel_challenge(p_challenge uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c challenges;
  m matches;
  me uuid := auth.uid();
  me_alias text;
  other uuid;
begin
  perform public.require_active();
  select * into c from challenges where id = p_challenge for update;
  if not found or me is null or me not in (c.from_id, coalesce(c.to_id, c.from_id)) then raise exception 'Este reto no es tuyo'; end if;
  other := case when me = c.from_id then c.to_id else c.from_id end;
  select alias into me_alias from profiles where id = me;

  if c.status = 'pending' then
    if me <> c.from_id then raise exception 'Para no jugar, rechaza el reto'; end if;
    update challenges set status = 'cancelled', responded_at = now() where id = c.id;
    if other is not null then
      insert into notifications (user_id, kind, title, body, url)
      values (other, 'challenge_cancelled', format('%s retiró su reto', me_alias), null, '/duelos/' || c.id);
    end if;
  elsif c.status = 'accepted' then
    select * into m from matches where challenge_id = c.id for update;
    if m.status <> 'pending' then
      raise exception 'Ya hay un resultado reportado: confírmalo o dispútalo';
    end if;
    delete from matches where id = m.id;
    update challenges set status = 'cancelled', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (other, 'duel_cancelled', format('%s anuló el duelo', me_alias), 'No se jugó o no llegó a tener resultado.', '/duelos/' || c.id);
  else
    raise exception 'Este reto ya está cerrado';
  end if;
end $$;

-- Igual que antes, con el texto propio de un reto abierto que nadie aceptó.
create or replace function public.expire_challenges()
returns void language plpgsql security definer set search_path = public as $$
begin
  with gone as (
    update challenges set status = 'expired', responded_at = now()
    where status = 'pending' and expires_at <= now()
    returning id, from_id, to_id
  )
  insert into notifications (user_id, kind, title, body, url)
  select g.from_id, 'challenge_expired', 'Reto caducado',
         case when g.to_id is null then 'Nadie aceptó tu reto abierto a tiempo.'
              else format('%s no respondió a tu reto a tiempo.', p.alias) end,
         '/duelos/' || g.id
  from gone g left join profiles p on p.id = g.to_id;
end $$;

revoke execute on function public.expire_challenges() from public, anon, authenticated;
grant execute on function
  public.send_open_challenge(int, timestamptz, int, int, text, uuid),
  public.accept_open_challenge(uuid)
  to authenticated;
