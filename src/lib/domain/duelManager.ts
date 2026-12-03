/**
 * Gestor de duelo (RF-101 a RF-108 de docs/extension-jugador.html): la partida es una
 * lista de eventos y su estado se calcula reproduciéndolos en orden. Así un móvil solo
 * (guardado en el navegador) y dos móviles sincronizados (eventos en Postgres por
 * Realtime) llegan al mismo estado, y al volver a la app se recupera tal cual.
 *
 * Lado 0 = player1 del duelo (quien retó); lado 1 = player2.
 */

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** Lo que se guarda de cada acción. `by` es el lado de quien la hizo (null con un solo móvil). */
export type ManagerEvent =
  | { k: "lp"; side: Side; delta: number }
  | { k: "half"; side: Side }
  | { k: "undo" }
  | { k: "redo" }
  | { k: "turn"; delta: 1 | -1 }
  | { k: "coin"; result: "cara" | "cruz" }
  | { k: "dice"; result: number }
  | { k: "first"; side: Side }
  | { k: "timer"; action: "start" | "pause" | "reset"; minutes?: number }
  | { k: "surrender"; side: Side }
  | { k: "game_confirm"; game: number; winner: Side }
  | { k: "game_cancel"; game: number }
  | { k: "autosave"; on: boolean };

export interface StampedEvent { id: number; at: number; by: Side | null; e: ManagerEvent }

export interface LogEntry { side: Side; delta: number; lpAfter: number; at: number; half: boolean }

/** Partida terminada. `startedAt` y `endedAt` son marcas de tiempo (ms) de su primer evento y de su confirmación. */
export interface FinishedGame { winner: Side; lp: [number, number]; log: LogEntry[]; turns: number; startedAt: number; endedAt: number }

export interface ManagerState {
  bestOf: 1 | 3;
  startLp: number;
  /** Partidas terminadas, en orden. */
  games: FinishedGame[];
  score: [number, number];
  /** Partida en curso (índice = games.length). */
  lp: [number, number];
  log: LogEntry[];
  canUndo: boolean;
  canRedo: boolean;
  turn: number;
  first: Side | null;
  coin: { result: "cara" | "cruz"; at: number } | null;
  dice: { result: number; at: number } | null;
  timer: { minutes: number; runningSince: number | null; elapsedMs: number };
  /** Ganador propuesto de la partida en curso (0 LP o rendición), si lo hay. */
  proposal: { winner: Side; reason: "lp" | "surrender" } | null;
  /** Quién confirmó qué ganador en la partida en curso. */
  confirms: [Side | null, Side | null];
  autosave: [boolean, boolean];
  /** Ganador del duelo cuando alguien llega a las victorias del formato. */
  winner: Side | null;
}

export const DEFAULT_LP = 8000;
export const DEFAULT_ROUND_MINUTES = 40;
export const winsNeeded = (bestOf: 1 | 3) => (bestOf + 1) / 2;

interface Op { side: Side; delta: number; half: boolean }

/**
 * Reproduce los eventos. `confirmsNeeded` es 1 con un solo móvil (lo confirma quien lo
 * tiene) y 2 con dos móviles (cada jugador confirma en el suyo).
 */
export function replay(events: StampedEvent[], opts: { bestOf: 1 | 3; startLp: number; confirmsNeeded: 1 | 2 }): ManagerState {
  const { bestOf, startLp, confirmsNeeded } = opts;
  const need = winsNeeded(bestOf);
  const games: FinishedGame[] = [];
  const score: [number, number] = [0, 0];
  let applied: (Op & { at: number })[] = [];
  let undone: (Op & { at: number })[] = [];
  let turn = 1;
  let first: Side | null = null;
  let coin: ManagerState["coin"] = null;
  let dice: ManagerState["dice"] = null;
  const timer: ManagerState["timer"] = { minutes: DEFAULT_ROUND_MINUTES, runningSince: null, elapsedMs: 0 };
  let surrender: Side | null = null;
  let confirms: [Side | null, Side | null] = [null, null];
  const autosave: [boolean, boolean] = [false, false];
  let winner: Side | null = null;
  let gameStart: number | null = null;

  const lpOf = (ops: Op[]): [number, number] => {
    const lp: [number, number] = [startLp, startLp];
    for (const o of ops) lp[o.side] += o.delta;
    return lp;
  };
  const newGame = () => { applied = []; undone = []; turn = 1; first = null; surrender = null; confirms = [null, null]; gameStart = null; };

  for (const { at, by, e } of events) {
    if (winner !== null && e.k !== "autosave") continue; // el duelo terminó: solo cuenta el guardado
    if (gameStart === null && e.k !== "autosave") gameStart = at;
    switch (e.k) {
      case "lp":
      case "half": {
        const lp = lpOf(applied);
        const raw = e.k === "half" ? Math.ceil(lp[e.side] / 2) - lp[e.side] : Math.trunc(e.delta);
        const delta = Math.max(raw, -lp[e.side]); // los LP no bajan de 0
        if (delta === 0 && e.k === "lp") break;
        applied.push({ side: e.side, delta, half: e.k === "half", at });
        undone = [];
        break;
      }
      case "undo": { const op = applied.pop(); if (op) undone.push(op); break; }
      case "redo": { const op = undone.pop(); if (op) applied.push(op); break; }
      case "turn": turn = Math.max(1, turn + e.delta); break;
      case "coin": coin = { result: e.result, at }; break;
      case "dice": dice = { result: e.result, at }; break;
      case "first": first = e.side; break;
      case "timer":
        if (e.action === "start" && timer.runningSince === null) timer.runningSince = at;
        if (e.action === "pause" && timer.runningSince !== null) { timer.elapsedMs += at - timer.runningSince; timer.runningSince = null; }
        if (e.action === "reset") { timer.elapsedMs = 0; timer.runningSince = null; if (e.minutes) timer.minutes = e.minutes; }
        break;
      case "surrender": surrender = e.side; break;
      case "game_cancel":
        if (e.game === games.length) { surrender = null; confirms = [null, null]; }
        break;
      case "game_confirm": {
        if (e.game !== games.length) break;
        if (confirmsNeeded === 1) confirms = [e.winner, e.winner];
        else if (by !== null) confirms[by] = e.winner;
        if (confirms[0] !== null && confirms[0] === confirms[1]) {
          const w = confirms[0];
          games.push({ winner: w, lp: lpOf(applied), log: toLog(applied, startLp), turns: turn, startedAt: gameStart ?? at, endedAt: at });
          score[w]++;
          if (score[w] >= need) winner = w;
          else newGame();
        }
        break;
      }
      case "autosave": if (by !== null) autosave[by] = e.on; break;
    }
  }

  const lp = winner !== null ? games[games.length - 1].lp : lpOf(applied);
  const zero: Side | null = lp[0] === 0 ? 0 : lp[1] === 0 ? 1 : null;
  const proposal: ManagerState["proposal"] = winner !== null ? null
    : surrender !== null ? { winner: other(surrender), reason: "surrender" }
    : zero !== null ? { winner: other(zero), reason: "lp" } : null;

  return {
    bestOf, startLp, games, score, lp,
    log: winner !== null ? games[games.length - 1].log : toLog(applied, startLp),
    canUndo: winner === null && applied.length > 0,
    canRedo: winner === null && undone.length > 0,
    turn, first, coin, dice, timer, proposal,
    confirms: winner !== null ? [null, null] : confirms,
    autosave, winner,
  };
}

function toLog(ops: (Op & { at: number })[], startLp: number): LogEntry[] {
  const lp: [number, number] = [startLp, startLp];
  return ops.map((o) => {
    lp[o.side] += o.delta;
    return { side: o.side, delta: o.delta, lpAfter: lp[o.side], at: o.at, half: o.half };
  });
}

/** Milisegundos que le quedan a la ronda (negativo si se pasó). */
export function timerLeft(t: ManagerState["timer"], now: number): number {
  const elapsed = t.elapsedMs + (t.runningSince !== null ? now - t.runningSince : 0);
  return t.minutes * 60_000 - elapsed;
}

/** «39:58», «-0:12». */
export function formatClock(ms: number): string {
  const neg = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  return `${neg ? "-" : ""}${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Lee una cantidad escrita a mano («1500», «-800») o null si no vale. */
export function parseAmount(raw: string): number | null {
  const n = Number(raw.replace(/[.\s]/g, ""));
  return Number.isInteger(n) && n !== 0 && Math.abs(n) <= 99_999 ? n : null;
}
