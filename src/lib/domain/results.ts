/** Resultado de una partida confirmada. player2Id = null significa bye. */
export interface MatchResult {
  round: number;
  player1Id: string;
  player2Id: string | null;
  player1Games: number;
  player2Games: number;
}

export type Outcome = "win" | "draw" | "loss";

export function outcomeFor(m: MatchResult, playerId: string): Outcome {
  if (m.player2Id === null) return "win"; // bye
  const mine = m.player1Id === playerId ? m.player1Games : m.player2Games;
  const theirs = m.player1Id === playerId ? m.player2Games : m.player1Games;
  if (mine > theirs) return "win";
  if (mine < theirs) return "loss";
  return "draw";
}

/** Juegos de un bye: cuenta como victoria 2-0 (RF-16). */
export const BYE_GAMES = { won: 2, lost: 0 } as const;
