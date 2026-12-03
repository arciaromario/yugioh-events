-- Segundo ajuste de los duelos tras la revisión del PR (sigue a 20261220000000_duelos_ajustes.sql).
--
-- 1. Un duelo nunca tiene número de mesa: el check lo exige ya (table_number is null).
-- 2. Al anular un duelo aceptado (un jugador o un admin), responded_at pasa a ser la hora
--    de la anulación: la lista de duelos muestra esa fecha para los cerrados sin resultado.

alter table public.matches drop constraint matches_tournament_or_duel;
alter table public.matches add constraint matches_tournament_or_duel check (
  (challenge_id is null and tournament_id is not null and round_id is not null and table_number is not null)
  or (challenge_id is not null and tournament_id is null and round_id is null and table_number is null
      and best_of is not null and player2_id is not null)
);

-- responded_at = momento del último cambio de estado del reto (respuesta, retirada o anulación).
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
  if not found or me not in (c.from_id, c.to_id) then raise exception 'Este reto no es tuyo'; end if;
  other := case when me = c.from_id then c.to_id else c.from_id end;
  select alias into me_alias from profiles where id = me;

  if c.status = 'pending' then
    if me <> c.from_id then raise exception 'Para no jugar, rechaza el reto'; end if;
    update challenges set status = 'cancelled', responded_at = now() where id = c.id;
    insert into notifications (user_id, kind, title, body, url)
    values (other, 'challenge_cancelled', format('%s retiró su reto', me_alias), null, '/duelos/' || c.id);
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

create or replace function public.admin_void_duel(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  m matches;
begin
  perform public.require_admin();
  select challenge_id into cid from matches where id = p_match;
  if cid is null then raise exception 'Duelo no encontrado'; end if;
  perform 1 from challenges where id = cid for update;
  m := public.lock_duel(p_match);
  if auth.uid() in (m.player1_id, m.player2_id) then
    raise exception 'No puedes decidir un duelo en el que juegas: lo confirma tu rival u otro admin';
  end if;
  if m.status not in ('reported', 'disputed') then
    raise exception 'Solo se anula un duelo con resultado reportado o en disputa';
  end if;
  delete from matches where id = m.id;
  update challenges set status = 'cancelled', responded_at = now() where id = m.challenge_id;
  insert into notifications (user_id, kind, title, body, url)
  select u, 'duel_cancelled', 'Un admin anuló vuestro duelo', 'No cuenta para nada.', '/duelos/' || m.challenge_id
  from unnest(array[m.player1_id, m.player2_id]) u;
end $$;
