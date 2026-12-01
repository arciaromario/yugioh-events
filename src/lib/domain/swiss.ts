import type { Standing } from "./standings";

/** Emparejamiento de una ronda suiza (RF-14, RF-16). player2Id = null es bye. */
export interface Pairing {
  table: number;
  player1Id: string;
  player2Id: string | null;
}

export type Rng = () => number;

export function shuffle<T>(items: T[], rng: Rng = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ronda 1: al azar. */
export function pairFirstRound(playerIds: string[], rng: Rng = Math.random): Pairing[] {
  const order = shuffle(playerIds, rng);
  return pairInOrder(order, new Map(), new Set());
}

/**
 * Rondas siguientes: `standings` ya viene ordenada y sin jugadores retirados.
 * Empareja de arriba abajo evitando revanchas; si no hay forma, las permite.
 */
export function pairSwissRound(standings: Standing[]): Pairing[] {
  const order = standings.map((s) => s.playerId);
  const previous = new Map(standings.map((s) => [s.playerId, new Set(s.opponents)]));
  const hadBye = new Set(standings.filter((s) => s.hadBye).map((s) => s.playerId));
  return pairInOrder(order, previous, hadBye);
}

function pairInOrder(order: string[], previous: Map<string, Set<string>>, hadBye: Set<string>): Pairing[] {
  let pool = [...order];
  let bye: string | null = null;
  if (pool.length % 2 === 1) {
    // Bye al peor clasificado que aún no haya tenido uno.
    bye = [...pool].reverse().find((id) => !hadBye.has(id)) ?? pool[pool.length - 1];
    pool = pool.filter((id) => id !== bye);
  }

  const played = (a: string, b: string) => previous.get(a)?.has(b) ?? false;
  const pairs = backtrack(pool, played) ?? backtrack(pool, () => false)!;

  const result: Pairing[] = pairs.map(([a, b], i) => ({ table: i + 1, player1Id: a, player2Id: b }));
  if (bye) result.push({ table: result.length + 1, player1Id: bye, player2Id: null });
  return result;
}

function backtrack(pool: string[], played: (a: string, b: string) => boolean): [string, string][] | null {
  if (pool.length === 0) return [];
  const [first, ...rest] = pool;
  for (let i = 0; i < rest.length; i++) {
    if (played(first, rest[i])) continue;
    const remaining = rest.filter((_, j) => j !== i);
    const sub = backtrack(remaining, played);
    if (sub) return [[first, rest[i]], ...sub];
  }
  return null;
}
