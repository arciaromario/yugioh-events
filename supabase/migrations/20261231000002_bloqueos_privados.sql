-- Correcciones de la revisión de la fase 4 (RF-95, RF-98):
-- · blocked_with_me() se podía llamar por RPC y dejaba saber si otro jugador te había
--   bloqueado. La regla de seguir pasa a un trigger (sin permiso de ejecución para nadie)
--   y la función desaparece.
-- · Al quitar el deck de la inscripción se borra también el nombre que venía de ese deck,
--   para que no quede un deck fantasma en la lista de inscritos. Un nombre escrito a mano
--   al reservar (sin deck_id) se mantiene.

-- ───────────────────────── Seguir sin delatar bloqueos ─────────────────────────
drop policy "seguir" on public.follows;
create policy "seguir" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()));

create or replace function public.follows_block_guard()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_blocked(new.follower_id, new.followee_id) then
    if exists (select 1 from blocks where blocker_id = new.follower_id and blocked_id = new.followee_id) then
      raise exception 'Has bloqueado a este jugador. Desbloquéalo desde su perfil para seguirlo.';
    end if;
    raise exception 'No puedes seguir a este jugador.';
  end if;
  return new;
end $$;
create trigger follows_block_guard before insert on public.follows
  for each row execute function public.follows_block_guard();

revoke execute on function public.follows_block_guard from public, anon, authenticated;
drop function public.blocked_with_me(uuid);

-- ───────────────────────── Quitar el deck de la inscripción ─────────────────────────
create or replace function public.set_registration_deck(p_tournament uuid, p_deck uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  st tournament_status;
  dname text;
begin
  perform public.require_active();
  select status into st from tournaments where id = p_tournament;
  if st is null then raise exception 'Torneo no encontrado.'; end if;
  if st not in ('published', 'registration_closed') then
    raise exception 'El deck se puede cambiar solo hasta que empieza el torneo.';
  end if;
  if p_deck is not null then
    select name into dname from decks where id = p_deck and owner_id = me;
    if dname is null then raise exception 'Ese deck no es tuyo.' using errcode = '42501'; end if;
  end if;
  -- En el SET, deck_id es el valor anterior: si el nombre venía de un deck, se quita con él.
  update registrations
     set deck_name = case when p_deck is not null then dname
                          when deck_id is not null then null
                          else deck_name end,
         deck_id = p_deck
   where tournament_id = p_tournament and player_id = me;
  if not found then raise exception 'No estás inscrito en este torneo.'; end if;
end $$;
