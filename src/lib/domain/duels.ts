/**
 * Duelos amistosos (RF-79 a RF-84 de docs/extension-jugador.html): lógica pura que
 * comparten las pantallas. Las reglas de verdad (límites, permisos, Elo) viven en
 * Postgres; esto solo decide qué mostrar.
 */

export type ChallengeStatus = "pending" | "accepted" | "declined" | "cancelled" | "expired";
export type DuelMatchStatus = "pending" | "reported" | "confirmed" | "disputed";

/** En qué punto está un duelo visto desde un jugador (o desde fuera, `me = null`). */
export type DuelPhase =
  | "received"      // te han retado: aceptar o rechazar
  | "open"          // reto abierto de otro, sin rival todavía: lo puedes aceptar
  | "sent"          // retaste y esperas respuesta
  | "to_report"     // aceptado: falta el resultado
  | "to_confirm"    // tu rival reportó: confirmar o disputar
  | "waiting"       // reportaste: espera a que tu rival confirme
  | "disputed"      // lo decidirá un admin
  | "done"          // confirmado
  | "declined" | "cancelled" | "expired";

export interface DuelState {
  status: ChallengeStatus;
  fromId: string;
  /** null en un reto abierto sin rival. */
  toId: string | null;
  expiresAt: string;
  match: { status: DuelMatchStatus; reportedBy: string | null } | null;
}

export function duelPhase(d: DuelState, me: string | null, now = Date.now()): DuelPhase {
  if (d.status === "pending") {
    if (new Date(d.expiresAt).getTime() <= now) return "expired";
    if (d.toId === null) return me === d.fromId ? "sent" : "open";
    return me === d.toId ? "received" : "sent";
  }
  if (d.status !== "accepted") return d.status;
  const m = d.match;
  if (!m || m.status === "pending") return "to_report";
  if (m.status === "confirmed") return "done";
  if (m.status === "disputed") return "disputed";
  return m.reportedBy === me ? "waiting" : me === d.fromId || me === d.toId ? "to_confirm" : "waiting";
}

/** Fases que piden algo al jugador, para ordenarlas primero. */
export const NEEDS_ME: DuelPhase[] = ["received", "to_confirm", "to_report"];

/** Marcadores posibles, con los juegos de quien reporta primero. Sin empates. */
export function scoreOptions(bestOf: 1 | 3): [number, number][] {
  return bestOf === 3 ? [[2, 0], [2, 1], [1, 2], [0, 2]] : [[1, 0], [0, 1]];
}

export function isValidScore(bestOf: 1 | 3, a: number, b: number): boolean {
  return scoreOptions(bestOf).some(([x, y]) => x === a && y === b);
}

/** «ganaste 2-1» o «perdiste 0-2», desde quien mira. */
export function outcome(mine: number, theirs: number): string {
  return `${mine > theirs ? "ganaste" : "perdiste"} ${mine}-${theirs}`;
}

/** Tiempo que le queda a un reto: «caduca en 47 h», «caduca en 20 min». */
export function expiresIn(expiresAt: string, now = Date.now()): string {
  const min = Math.ceil((new Date(expiresAt).getTime() - now) / 60_000);
  if (min <= 0) return "caducado";
  if (min < 60) return `caduca en ${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `caduca en ${h} h` : `caduca en ${Math.floor(h / 24)} días`;
}

/** Aviso para quien va a retar según los duelos con Elo que le quedan esta semana. */
export function eloLeftNote(left: number, cap: number, rival: string): string | null {
  if (cap === 0) return "Los duelos amistosos no cuentan para el Elo ahora mismo.";
  if (left <= 0) return `Ya jugaste esta semana los ${cap} duelos con Elo contra ${rival}: este no moverá el Elo.`;
  if (left === 1) return `Es tu último duelo con Elo de esta semana contra ${rival}.`;
  return null;
}
