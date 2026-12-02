/** Ranking Elo (RF-35). Valores por defecto; en producción vienen de app_settings. */
export interface EloConfig {
  initial: number;
  kBase: number;
  kProvisional: number;
  provisionalGames: number;
}

export const DEFAULT_ELO_CONFIG: EloConfig = {
  initial: 1500,
  kBase: 32,
  kProvisional: 40,
  provisionalGames: 10,
};

/** Probabilidad esperada de que A gane a B. */
export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

/** K más alto durante las primeras partidas para que un jugador nuevo se ubique rápido. */
export function kFactor(matchesPlayed: number, cfg: EloConfig = DEFAULT_ELO_CONFIG): number {
  return matchesPlayed < cfg.provisionalGames ? cfg.kProvisional : cfg.kBase;
}

export interface EloPlayer {
  rating: number;
  matchesPlayed: number;
}

/**
 * Cambio de Elo de una partida. `scoreA` es 1 (gana A), 0.5 (empate) o 0 (gana B).
 * Cada jugador usa su propio K, así que los cambios no son siempre simétricos.
 */
export function eloChange(
  a: EloPlayer,
  b: EloPlayer,
  scoreA: 1 | 0.5 | 0,
  cfg: EloConfig = DEFAULT_ELO_CONFIG,
): { deltaA: number; deltaB: number } {
  const expA = expectedScore(a.rating, b.rating);
  const deltaA = Math.round(kFactor(a.matchesPlayed, cfg) * (scoreA - expA));
  const deltaB = Math.round(kFactor(b.matchesPlayed, cfg) * (1 - scoreA - (1 - expA)));
  return { deltaA, deltaB };
}

export interface EloMatch {
  player1Id: string;
  player2Id: string;
  /** 1 gana el jugador 1, 0.5 empate, 0 gana el jugador 2. */
  score1: 1 | 0.5 | 0;
}

export interface EloState {
  rating: number;
  peak: number;
  matchesPlayed: number;
}

/**
 * Reproduce el Elo de una lista de partidas en orden, empezando todos en el valor
 * inicial (RF-38: Elo de una temporada). Devuelve el estado final de cada jugador y,
 * por partida, el cambio de cada uno.
 */
export function replayElo(matches: EloMatch[], cfg: EloConfig = DEFAULT_ELO_CONFIG) {
  const state = new Map<string, EloState>();
  const get = (id: string) => {
    let s = state.get(id);
    if (!s) { s = { rating: cfg.initial, peak: cfg.initial, matchesPlayed: 0 }; state.set(id, s); }
    return s;
  };
  const deltas = matches.map((m) => {
    const a = get(m.player1Id), b = get(m.player2Id);
    const { deltaA, deltaB } = eloChange(a, b, m.score1, cfg);
    for (const [s, d] of [[a, deltaA], [b, deltaB]] as const) {
      s.rating += d;
      s.peak = Math.max(s.peak, s.rating);
      s.matchesPlayed += 1;
    }
    return { [m.player1Id]: deltaA, [m.player2Id]: deltaB } as Record<string, number>;
  });
  return { state, deltas };
}
