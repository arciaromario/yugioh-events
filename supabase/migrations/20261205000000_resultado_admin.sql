-- El admin pone y confirma el resultado de una partida no cerrada (RF-29):
-- pendiente (nadie reportó), por confirmar o en disputa. Al confirmar se aplica el Elo.
-- Corregir una partida ya confirmada (RF-18) necesita recalcular el Elo y llega aparte.

create or replace function public.admin_set_result(p_match uuid, p_player1_games int, p_player2_games int)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  phase round_phase;
  bo smallint;
  t_status tournament_status;
begin
  perform public.require_admin();
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  if m.player2_id is null then raise exception 'Un bye no tiene resultado que confirmar'; end if;
  if m.status = 'confirmed' then
    raise exception 'La partida ya está confirmada. Para corregirla hará falta recalcular el Elo (próximamente).';
  end if;

  select r.phase, t.best_of, t.status into phase, bo, t_status
    from rounds r join tournaments t on t.id = r.tournament_id where r.id = m.round_id;
  if t_status not in ('swiss', 'top_cut') then raise exception 'El torneo no está en curso'; end if;
  if p_player1_games < 0 or p_player2_games < 0 or greatest(p_player1_games, p_player2_games) > (bo + 1) / 2 then
    raise exception 'Resultado no válido para Bo%', bo;
  end if;
  if phase = 'top' and p_player1_games = p_player2_games then
    raise exception 'En el top no hay empates';
  end if;

  update matches set
    player1_games = p_player1_games,
    player2_games = p_player2_games,
    status = 'confirmed',
    reported_by = coalesce(reported_by, auth.uid()),
    reported_at = coalesce(reported_at, now()),
    confirmed_at = now()
  where id = p_match;

  perform public.apply_elo(p_match);
end $$;
