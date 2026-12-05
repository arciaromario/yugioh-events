import type { SupabaseClient } from "@supabase/supabase-js";
import { computeStandings, type Standing } from "./domain/standings";
import type { MatchResult } from "./domain/results";
import type { Tournament } from "./types";

export type MatchStatus = "pending" | "reported" | "confirmed" | "disputed";

export interface PlayerRef {
  id: string;
  alias: string;
  avatar_url: string | null;
  elo: number;
}

export interface TournamentMatch {
  id: string;
  table: number;
  p1: PlayerRef;
  p2: PlayerRef | null; // null = bye
  p1Games: number | null;
  p2Games: number | null;
  status: MatchStatus;
  /** Ganada por abandono del rival (sin Elo). */
  walkover: boolean;
}

export interface TournamentRound {
  number: number;
  phase: "swiss" | "top";
  matches: TournamentMatch[];
  confirmed: number;
}

export interface StandingRow extends Standing {
  position: number;
  player: PlayerRef;
}

export type RegistrationStatus = "confirmed" | "waitlist" | "dropped" | "disqualified";

export interface Registration {
  player: PlayerRef;
  status: RegistrationStatus;
  deck: string | null;
  swissPosition: number | null;
  finalPosition: number | null;
}

export interface TournamentView {
  tournament: Tournament;
  registrations: Registration[];
  confirmed: Registration[];
  waitlist: Registration[];
  rounds: TournamentRound[]; // la más reciente primero
  standings: StandingRow[];
  /** Ronda en curso (suiza o del top), con su progreso. */
  current: TournamentRound | null;
  /** Rondas del top, de la primera a la final. */
  topRounds: TournamentRound[];
  /** Inscritos ordenados por posición final (torneo finalizado). */
  finalStandings: Registration[];
  /** Estado de cada jugador en el torneo, para marcar retirados y descalificados. */
  statusOf: Record<string, RegistrationStatus>;
  /** ¿Se puede generar la siguiente ronda suiza? */
  canAdvance: boolean;
  /** ¿Se puede rehacer la ronda suiza en curso? (ninguna partida con resultado real) */
  canRepair: boolean;
  swissFinished: boolean;
}

const PLAYER = "id, alias, avatar_url, elo";

/**
 * Datos en bruto de un torneo: el torneo, sus inscritos y sus rondas (la más reciente
 * primero). Es lo que se guarda en el teléfono para gestionarlo sin conexión (RF-166).
 */
export interface TournamentRaw {
  tournament: Tournament;
  registrations: Registration[];
  rounds: TournamentRound[];
}

/** Todo lo que muestra el detalle del torneo: inscritos, rondas y clasificación en vivo (RF-25, RF-34). */
export async function loadTournament(supabase: SupabaseClient, id: string): Promise<TournamentView | null> {
  const raw = await loadTournamentRaw(supabase, id);
  return raw ? buildTournamentView(raw) : null;
}

export async function loadTournamentRaw(supabase: SupabaseClient, id: string): Promise<TournamentRaw | null> {
  const { data: tournament } = await supabase.from("tournaments").select("*").eq("id", id).maybeSingle<Tournament>();
  if (!tournament) return null;

  const [regs, rounds] = await Promise.all([
    supabase
      .from("registrations")
      .select(`status, deck_name, created_at, swiss_position, final_position, player:profiles(${PLAYER})`)
      .eq("tournament_id", id)
      .in("status", ["confirmed", "waitlist", "dropped", "disqualified"])
      .order("created_at"),
    supabase
      .from("rounds")
      .select(`number, phase, matches(id, table_number, status, player1_games, player2_games, walkover,
        p1:profiles!matches_player1_id_fkey(${PLAYER}), p2:profiles!matches_player2_id_fkey(${PLAYER}))`)
      .eq("tournament_id", id)
      .order("number", { ascending: false }),
  ]);

  const registrations: Registration[] = ((regs.data ?? []) as unknown as {
    status: RegistrationStatus; deck_name: string | null; player: PlayerRef; swiss_position: number | null; final_position: number | null;
  }[]).map((r) => ({ player: r.player, status: r.status, deck: r.deck_name, swissPosition: r.swiss_position, finalPosition: r.final_position }));

  const roundList: TournamentRound[] = ((rounds.data ?? []) as unknown as {
    number: number; phase: "swiss" | "top";
    matches: { id: string; table_number: number; status: MatchStatus; player1_games: number | null; player2_games: number | null; walkover: boolean; p1: PlayerRef; p2: PlayerRef | null }[];
  }[]).map((r) => {
    const matches = r.matches
      .map((m) => ({ id: m.id, table: m.table_number, p1: m.p1, p2: m.p2, p1Games: m.player1_games, p2Games: m.player2_games, status: m.status, walkover: m.walkover }))
      .sort((a, b) => a.table - b.table);
    return { number: r.number, phase: r.phase, matches, confirmed: matches.filter((m) => m.status === "confirmed").length };
  });

  return { tournament, registrations, rounds: roundList };
}

/** Calcula la vista (clasificación, ronda en curso, qué se puede hacer) a partir de los datos en bruto. */
export function buildTournamentView({ tournament, registrations, rounds: roundList }: TournamentRaw): TournamentView {
  // Clasificación del suizo solo con partidas confirmadas.
  const confirmedRegs = registrations.filter((r) => r.status === "confirmed");
  const players = new Map(confirmedRegs.map((r) => [r.player.id, r.player]));
  const results: MatchResult[] = roundList
    .filter((r) => r.phase === "swiss")
    .flatMap((r) => r.matches
      .filter((m) => m.status === "confirmed")
      .map((m) => ({ round: r.number, player1Id: m.p1.id, player2Id: m.p2?.id ?? null, player1Games: m.p1Games ?? 0, player2Games: m.p2Games ?? 0 })));
  for (const r of roundList) for (const m of r.matches) {
    players.set(m.p1.id, players.get(m.p1.id) ?? m.p1);
    if (m.p2) players.set(m.p2.id, players.get(m.p2.id) ?? m.p2);
  }
  const standings: StandingRow[] = roundList.length
    ? computeStandings([...players.keys()], results).map((s, i) => ({ ...s, position: i + 1, player: players.get(s.playerId)! }))
    : [];

  const inProgress = tournament.status === "swiss" || tournament.status === "top_cut";
  const current = inProgress ? roundList.find((r) => r.number === tournament.current_round) ?? null : null;
  const roundDone = !!current && current.confirmed === current.matches.length;
  const swissFinished = tournament.status === "swiss" && roundDone && tournament.current_round >= (tournament.swiss_rounds ?? 0);

  return {
    tournament,
    registrations,
    confirmed: confirmedRegs,
    waitlist: registrations.filter((r) => r.status === "waitlist"),
    rounds: roundList,
    standings,
    current,
    canAdvance: tournament.status === "swiss" && roundDone && !swissFinished,
    canRepair: tournament.status === "swiss" && !!current
      && current.matches.every((m) => m.p2 === null || m.walkover || m.status === "pending"),
    swissFinished,
    topRounds: roundList.filter((r) => r.phase === "top").sort((a, b) => a.number - b.number),
    finalStandings: registrations
      .filter((r) => r.finalPosition !== null)
      .sort((a, b) => (a.finalPosition ?? 0) - (b.finalPosition ?? 0)),
    statusOf: Object.fromEntries(registrations.map((r) => [r.player.id, r.status])),
  };
}
