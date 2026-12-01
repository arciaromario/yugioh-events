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
