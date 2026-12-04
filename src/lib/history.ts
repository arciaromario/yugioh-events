import type { SupabaseClient } from "@supabase/supabase-js";

/** Una partida vista desde un jugador (historial y cara a cara). */
export interface HistoryMatch {
  id: string;
  playedAt: string;
  /** null en un duelo amistoso. */
  tournamentId: string | null;
  tournament: string;
  /** A dónde lleva la fila: el torneo o el duelo. */
  href: string;
  round: string;
  rival: { id: string; alias: string; avatar_url: string | null } | null; // null = bye
  myGames: number;
  theirGames: number;
  walkover: boolean;
  /** Cambio de Elo del jugador; null si la partida no contó (bye, abandono o duelo sobre el tope). */
  delta: number | null;
}

type Raw = {
  id: string; confirmed_at: string | null; created_at: string;
  player1_id: string; player2_id: string | null; player1_games: number; player2_games: number; walkover: boolean;
  challenge_id: string | null; best_of: 1 | 3 | null;
  tournament: { id: string; name: string } | null;   // null = duelo amistoso
  round: { number: number; phase: "swiss" | "top" } | null;
  p1: { id: string; alias: string; avatar_url: string | null };
  p2: { id: string; alias: string; avatar_url: string | null } | null;
  elo: { player_id: string; delta: number }[];
};

const SELECT = `id, confirmed_at, created_at, player1_id, player2_id, player1_games, player2_games, walkover, challenge_id, best_of,
  tournament:tournaments(id, name), round:rounds(number, phase),
  p1:profiles!matches_player1_id_fkey(id, alias, avatar_url),
  p2:profiles!matches_player2_id_fkey(id, alias, avatar_url),
  elo:elo_history(player_id, delta)`;

function fromSide(m: Raw, playerId: string): HistoryMatch {
  const iAmP1 = m.player1_id === playerId;
  return {
    id: m.id,
    playedAt: m.confirmed_at ?? m.created_at,
    tournamentId: m.tournament?.id ?? null,
    tournament: m.tournament?.name ?? "Duelo amistoso",
    href: m.tournament ? `/torneos/${m.tournament.id}` : `/duelos/${m.challenge_id}`,
    round: m.round ? (m.round.phase === "top" ? "Top cut" : `Ronda ${m.round.number}`) : `Bo${m.best_of}`,
    rival: iAmP1 ? m.p2 : m.p1,
    myGames: iAmP1 ? m.player1_games : m.player2_games,
    theirGames: iAmP1 ? m.player2_games : m.player1_games,
    walkover: m.walkover,
    delta: m.elo.find((e) => e.player_id === playerId)?.delta ?? null,
  };
}

/** Historial completo de partidas confirmadas de un jugador, paginado (RF-40). */
export async function loadMatchHistory(supabase: SupabaseClient, playerId: string, page: number, pageSize = 20) {
  const from = (page - 1) * pageSize;
  const { data, count } = await supabase
    .from("matches")
    .select(SELECT, { count: "exact" })
    .eq("status", "confirmed")
    .or(`player1_id.eq.${playerId},player2_id.eq.${playerId}`)
    .order("confirmed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  return {
    matches: ((data ?? []) as unknown as Raw[]).map((m) => fromSide(m, playerId)),
    total: count ?? 0,
    pages: Math.max(1, Math.ceil((count ?? 0) / pageSize)),
  };
}

export interface HeadToHead {
  matches: HistoryMatch[]; // desde el punto de vista de A
  wins: number;            // victorias de A
  draws: number;
  losses: number;          // victorias de B
  gamesFor: number;        // juegos ganados por A
  gamesAgainst: number;    // juegos ganados por B
  eloDiff: number;         // Elo que A ha ganado (o perdido) contra B (RF-94)
}

/** Balance y partidas entre dos jugadores, desde el punto de vista de A (RF-41). */
export async function loadHeadToHead(supabase: SupabaseClient, aId: string, bId: string): Promise<HeadToHead> {
  const { data } = await supabase
    .from("matches")
    .select(SELECT)
    .eq("status", "confirmed")
    .or(`and(player1_id.eq.${aId},player2_id.eq.${bId}),and(player1_id.eq.${bId},player2_id.eq.${aId})`)
    .order("confirmed_at", { ascending: false, nullsFirst: false });
  const matches = ((data ?? []) as unknown as Raw[]).map((m) => fromSide(m, aId));
  return {
    matches,
    wins: matches.filter((m) => m.myGames > m.theirGames).length,
    draws: matches.filter((m) => m.myGames === m.theirGames).length,
    losses: matches.filter((m) => m.myGames < m.theirGames).length,
    gamesFor: matches.reduce((n, m) => n + m.myGames, 0),
    gamesAgainst: matches.reduce((n, m) => n + m.theirGames, 0),
    eloDiff: matches.reduce((n, m) => n + (m.delta ?? 0), 0),
  };
}
