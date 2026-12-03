/**
 * Resumen de un duelo jugado con el gestor (RF-109): duración, LP de cada partida para la
 * gráfica y momentos clave. Lo calcula el móvil al terminar y se guarda en duel_summaries.
 * Lado 0 = player1 de la partida; lado 1 = player2.
 */
import type { ManagerState, Side } from "./duelManager";

/** Punto de la gráfica: [ms desde el inicio de la partida, LP del lado 0, LP del lado 1]. */
export type SummaryPoint = [number, number, number];
export interface SummaryGame { winner: Side; turns: number; ms: number; points: SummaryPoint[] }
export interface DuelSummary { v: 1; startLp: number; ms: number; games: SummaryGame[] }

/** Máximo de puntos por partida: si hay más, se reparten a lo largo de la partida. */
export const MAX_POINTS = 150;

export function buildSummary(state: ManagerState): DuelSummary | null {
  if (state.winner === null || state.games.length === 0) return null;
  const games = state.games.map((g): SummaryGame => {
    const lp: [number, number] = [state.startLp, state.startLp];
    const points: SummaryPoint[] = [[0, lp[0], lp[1]]];
    for (const l of g.log) {
      lp[l.side] = l.lpAfter;
      points.push([Math.max(0, l.at - g.startedAt), lp[0], lp[1]]);
    }
    return { winner: g.winner, turns: g.turns, ms: Math.max(0, g.endedAt - g.startedAt), points: thin(points) };
  });
  const first = state.games[0];
  const last = state.games[state.games.length - 1];
  return { v: 1, startLp: state.startLp, ms: Math.max(0, last.endedAt - first.startedAt), games };
}

/** Reduce los puntos a MAX_POINTS conservando el primero y el último. */
function thin(points: SummaryPoint[]): SummaryPoint[] {
  if (points.length <= MAX_POINTS) return points;
  const step = (points.length - 1) / (MAX_POINTS - 1);
  return Array.from({ length: MAX_POINTS }, (_, i) => points[Math.round(i * step)]);
}

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const isSide = (n: unknown): n is Side => n === 0 || n === 1;

/** Lee un resumen guardado; null si no tiene la forma esperada. */
export function parseSummary(raw: unknown): DuelSummary | null {
  const s = raw as Partial<DuelSummary> | null;
  if (!s || s.v !== 1 || !isInt(s.startLp) || !isInt(s.ms) || !Array.isArray(s.games) || s.games.length === 0) return null;
  for (const g of s.games) {
    if (!g || !isSide(g.winner) || !isInt(g.turns) || !isInt(g.ms) || !Array.isArray(g.points) || g.points.length === 0) return null;
    if (!g.points.every((p) => Array.isArray(p) && p.length === 3 && p.every(isInt))) return null;
  }
  return s as DuelSummary;
}

/** ¿El resumen cuadra con el marcador guardado? Si no (p. ej. se corrigió a mano), no se muestra. */
export function matchesScore(s: DuelSummary, p1Games: number | null, p2Games: number | null): boolean {
  const wins = [0, 0];
  for (const g of s.games) wins[g.winner]++;
  return wins[0] === p1Games && wins[1] === p2Games;
}

export interface KeyMoments {
  /** El mayor golpe de LP de una sola vez. */
  biggestHit: { side: Side; amount: number; game: number } | null;
  /** Partidas que ganó quien llegó a ir perdiendo por 3000 LP o más. */
  comebacks: { game: number; side: Side; deficit: number }[];
  longestGame: { game: number; ms: number } | null;
}

export const COMEBACK_LP = 3000;

export function keyMoments(s: DuelSummary): KeyMoments {
  let biggestHit: KeyMoments["biggestHit"] = null;
  const comebacks: KeyMoments["comebacks"] = [];
  s.games.forEach((g, game) => {
    let deficit = 0;
    for (let i = 1; i < g.points.length; i++) {
      const [, a, b] = g.points[i];
      const [, pa, pb] = g.points[i - 1];
      for (const [side, hit] of [[0, pa - a], [1, pb - b]] as [Side, number][]) {
        if (hit > 0 && (!biggestHit || hit > biggestHit.amount)) biggestHit = { side, amount: hit, game };
      }
      const mine = g.winner === 0 ? a : b;
      const theirs = g.winner === 0 ? b : a;
      deficit = Math.max(deficit, theirs - mine);
    }
    if (deficit >= COMEBACK_LP) comebacks.push({ game, side: g.winner, deficit });
  });
  const longest = s.games.reduce<KeyMoments["longestGame"]>((best, g, game) => (!best || g.ms > best.ms ? { game, ms: g.ms } : best), null);
  return { biggestHit, comebacks, longestGame: s.games.length > 1 ? longest : null };
}

/** «12 min», «1 h 05 min», «menos de 1 min». */
export function formatDuration(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "menos de 1 min";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}
