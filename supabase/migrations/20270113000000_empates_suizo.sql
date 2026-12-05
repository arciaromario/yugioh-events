-- Empates en el suizo de los torneos: vuelven a poder reportarse, pero no dan puntos
-- (victoria 3; empate y derrota, 0, lo calcula la clasificación en src/lib/domain/standings.ts).
-- Un empate es un marcador igualado por debajo de los juegos que hacen falta para ganar:
-- 1-1 o 0-0 en Bo3, 0-0 en Bo1. En el top sigue habiendo siempre un ganador.
-- Para el Elo el empate cuenta como medio punto, como en los empates antiguos (apply_elo).

CREATE OR REPLACE FUNCTION public.report_result(p_match uuid, p_my_games integer, p_their_games integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
  if p_my_games = p_their_games and phase = 'top' then
    raise exception 'En el top no hay empates: la partida tiene que tener un ganador';
  end if;
  if least(p_my_games, p_their_games) < 0
     or (p_my_games = p_their_games and p_my_games >= (bo + 1) / 2)
     or (p_my_games <> p_their_games and greatest(p_my_games, p_their_games) <> (bo + 1) / 2) then
    raise exception 'Resultado no válido para Bo%', bo;
  end if;

  update matches set
    player1_games = case when auth.uid() = m.player1_id then p_my_games else p_their_games end,
    player2_games = case when auth.uid() = m.player1_id then p_their_games else p_my_games end,
    status = 'reported', reported_by = auth.uid(), reported_at = now()
  where id = p_match;
end $$;

CREATE OR REPLACE FUNCTION public.admin_set_result(p_match uuid, p_player1_games integer, p_player2_games integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  m matches;
  phase round_phase;
  bo smallint;
  t_status tournament_status;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  perform public.require_match_decider(m);
  if m.player2_id is null then raise exception 'Un bye no tiene resultado que confirmar'; end if;
  if m.status = 'confirmed' then
    raise exception 'La partida ya está confirmada. Para corregirla hará falta recalcular el Elo (próximamente).';
  end if;

  select r.phase, t.best_of, t.status into phase, bo, t_status
    from rounds r join tournaments t on t.id = r.tournament_id where r.id = m.round_id;
  if t_status not in ('swiss', 'top_cut') then raise exception 'El torneo no está en curso'; end if;
  if p_player1_games = p_player2_games and phase = 'top' then
    raise exception 'En el top no hay empates: la partida tiene que tener un ganador';
  end if;
  if least(p_player1_games, p_player2_games) < 0
     or (p_player1_games = p_player2_games and p_player1_games >= (bo + 1) / 2)
     or (p_player1_games <> p_player2_games and greatest(p_player1_games, p_player2_games) <> (bo + 1) / 2) then
    raise exception 'Resultado no válido para Bo%', bo;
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
  perform public.log_action('tournament', m.tournament_id, 'match.decided', jsonb_build_object('match', p_match, 'from_status', m.status, 'reported', case when m.player1_games is null then null else jsonb_build_array(m.player1_games, m.player2_games) end, 'result', jsonb_build_array(p_player1_games, p_player2_games)));
end $$;

CREATE OR REPLACE FUNCTION public.correct_result(p_match uuid, p_player1_games integer, p_player2_games integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  m matches;
  phase round_phase;
  rnum int;
  t tournaments;
begin
  select * into m from matches where id = p_match for update;
  if not found then raise exception 'Partida no encontrada'; end if;
  perform public.require_match_decider(m);
  if m.status <> 'confirmed' or m.player2_id is null then raise exception 'Solo se corrigen partidas confirmadas'; end if;
  if m.walkover then raise exception 'Una victoria por abandono no se corrige'; end if;

  select r.phase, r.number into phase, rnum from rounds r where r.id = m.round_id;
  select * into t from tournaments where id = m.tournament_id for update;
  if t.status not in ('swiss', 'top_cut') then raise exception 'Solo se corrigen resultados de torneos en curso'; end if;
  if phase = 'top' and rnum <> t.current_round then
    raise exception 'En el top solo se corrige la fase en curso: la siguiente ya se emparejó con este ganador';
  end if;
  if p_player1_games = p_player2_games and phase = 'top' then
    raise exception 'En el top no hay empates: la partida tiene que tener un ganador';
  end if;
  if least(p_player1_games, p_player2_games) < 0
     or (p_player1_games = p_player2_games and p_player1_games >= (t.best_of + 1) / 2)
     or (p_player1_games <> p_player2_games and greatest(p_player1_games, p_player2_games) <> (t.best_of + 1) / 2) then
    raise exception 'Resultado no válido para Bo%', t.best_of;
  end if;
  if p_player1_games = m.player1_games and p_player2_games = m.player2_games then
    raise exception 'Ese ya es el resultado de la partida';
  end if;

  update matches set player1_games = p_player1_games, player2_games = p_player2_games where id = p_match;
  perform public.recalc_elo();
  perform public.log_action('tournament', m.tournament_id, 'match.corrected', jsonb_build_object('match', p_match, 'round', rnum, 'phase', phase, 'from', jsonb_build_array(m.player1_games, m.player2_games), 'to', jsonb_build_array(p_player1_games, p_player2_games)));
end $$;
