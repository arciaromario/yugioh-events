-- Accounts (RF-04): a deactivated account cannot reserve, report, confirm or dispute.
-- reserve_spot already checked it; the result functions are added here.

create or replace function public.require_active()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and is_active) then
    raise exception 'Tu cuenta está desactivada. Habla con el administrador.';
  end if;
end $$;

create or replace function public.report_result(p_match uuid, p_my_games int, p_their_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  phase round_phase;
  bo smallint;
begin
  perform public.require_active();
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

create or replace function public.confirm_result(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  perform public.require_active();
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.status <> 'reported' then raise exception 'No hay resultado pendiente de confirmar'; end if;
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
  perform public.require_active();
  select * into m from matches where id = p_match for update;
  if m.status <> 'reported' or auth.uid() not in (m.player1_id, m.player2_id) or auth.uid() = m.reported_by then
    raise exception 'No puedes disputar esta partida';
  end if;
  update matches set status = 'disputed' where id = p_match;
end $$;

-- An admin cannot remove their own admin role or deactivate themselves (so the
-- group can't be left without an admin by mistake).
create or replace function public.protect_profile_fields()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if not public.is_admin() then
      new.role := old.role;
      new.is_active := old.is_active;
      new.elo := old.elo;
      new.peak_elo := old.peak_elo;
      new.matches_played := old.matches_played;
    elsif new.id = auth.uid() and (new.role <> 'admin' or not new.is_active) then
      raise exception 'No puedes quitarte el rol de admin ni desactivar tu propia cuenta';
    end if;
  end if;
  return new;
end $$;
