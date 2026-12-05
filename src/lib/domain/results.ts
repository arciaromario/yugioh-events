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

export type RoundPhase = "swiss" | "top";

/** Juegos que hay que ganar para llevarse la partida: 1 en Bo1, 2 en Bo3. */
export const gamesToWin = (bestOf: number) => (bestOf + 1) / 2;

/**
 * Marcador válido de una partida de torneo. En el suizo cabe el empate (los dos con menos
 * juegos de los que hacen falta para ganar, p. ej. 1-1 en Bo3 al acabarse el tiempo); en el
 * top siempre hay un ganador.
 */
export function isValidScore(a: number, b: number, bestOf: number, phase: RoundPhase): boolean {
  const win = gamesToWin(bestOf);
  if (!Number.isInteger(a) || !Number.isInteger(b) || Math.min(a, b) < 0) return false;
  if (a === b) return phase === "swiss" && a < win;
  return Math.max(a, b) === win;
}

/** Marcadores que se ofrecen al reportar, con los juegos del primero delante. */
export function scoreOptions(bestOf: number, phase: RoundPhase): [number, number][] {
  const options: [number, number][] = bestOf === 3 ? [[2, 0], [2, 1], [1, 2], [0, 2]] : [[1, 0], [0, 1]];
  if (phase === "swiss") options.push(bestOf === 3 ? [1, 1] : [0, 0]);
  return options;
}
