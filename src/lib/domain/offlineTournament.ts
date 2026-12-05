import type { PlayerRef, TournamentMatch, TournamentRaw, TournamentRound } from "../tournament";
import type { PairingInput } from "../tournament-plan";
import { isValidScore } from "./results";

/**
 * Gestión del torneo sin conexión (RF-166, RF-167). Cada acción del organizador se guarda
 * como una operación en la cola del teléfono y se aplica aquí sobre los datos locales,
 * replicando lo que hacen en Postgres create_round, repair_round, admin_set_result,
 * correct_result, drop_player, close_swiss, advance_top y finish_tournament. Al volver la
 * conexión, las mismas operaciones se envían en orden a apply_offline_op, que llama a
 * esas funciones: así el resultado en el servidor es el mismo que vio el organizador.
 *
 * Las partidas se identifican por ronda y mesa, no por su id, porque las rondas creadas
 * sin conexión aún no existen en el servidor.
 */
export type OfflineOpBody =
  | { kind: "round"; number: number; pairings: PairingInput[] }
  | { kind: "repair"; pairings: PairingInput[] }
  | { kind: "result"; round: number; table: number; p1: string; p1Games: number; p2Games: number }
  | { kind: "drop"; player: string; disqualify: boolean }
  | { kind: "close_swiss"; ranking: string[]; pairings: PairingInput[] };

export type OfflineOp = OfflineOpBody & { id: string; at: string };

export class OfflineOpError extends Error {}

const fail = (msg: string): never => { throw new OfflineOpError(msg); };

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const recount = (r: TournamentRound) => { r.confirmed = r.matches.filter((m) => m.status === "confirmed").length; };

/** Aplica una operación y devuelve los datos nuevos (no modifica los recibidos). */
export function applyOfflineOp(input: TournamentRaw, op: OfflineOpBody): TournamentRaw {
  const raw = clone(input);
  const t = raw.tournament;
  const win = (t.best_of + 1) / 2;
  const playerById = new Map<string, PlayerRef>(raw.registrations.map((r) => [r.player.id, r.player]));
  const player = (id: string) => playerById.get(id) ?? fail("Ese jugador no está inscrito en el torneo.");
  const roundOf = (n: number) => raw.rounds.find((r) => r.number === n);
  const active = raw.registrations.filter((r) => r.status === "confirmed").map((r) => r.player.id).sort();

  const buildMatches = (n: number, pairings: PairingInput[], swiss: boolean): TournamentMatch[] =>
    pairings.map((p) => {
      const bye = swiss && p.p2 === null;
      return {
        id: `local-${n}-${p.table}`,
        table: p.table,
        p1: player(p.p1),
        p2: p.p2 ? player(p.p2) : null,
        p1Games: bye ? win : null,
        p2Games: bye ? 0 : null,
        status: bye ? ("confirmed" as const) : ("pending" as const),
        walkover: false,
      };
    }).sort((a, b) => a.table - b.table);

  const checkEveryone = (pairings: PairingInput[], msg: string) => {
    const given = pairings.flatMap((p) => (p.p2 ? [p.p1, p.p2] : [p.p1])).sort();
    if (given.length !== active.length || given.some((id, i) => id !== active[i])) fail(msg);
    if (pairings.filter((p) => p.p2 === null).length > 1) fail("Solo puede haber un bye por ronda.");
  };

  switch (op.kind) {
    case "round": {
      if (op.number === 1) {
        if (t.status !== "registration_closed") fail("Para empezar, las inscripciones deben estar cerradas y el torneo sin empezar.");
        if (t.swiss_rounds === null) fail("Define el número de rondas antes de empezar.");
      } else {
        if (t.status !== "swiss") fail("El torneo no está en la fase suiza.");
        if (op.number !== t.current_round + 1) fail(`Ahora solo se puede generar la ronda ${t.current_round + 1}.`);
        if (op.number > (t.swiss_rounds ?? 0)) fail(`La fase suiza ya tiene sus ${t.swiss_rounds} rondas.`);
        const cur = roundOf(t.current_round);
        const pending = cur ? cur.matches.filter((m) => m.status !== "confirmed").length : 0;
        if (pending > 0) fail(`Faltan ${pending} partidas por confirmar en la ronda ${t.current_round}.`);
      }
      if (active.length < 4) fail("Se necesitan al menos 4 jugadores.");
      checkEveryone(op.pairings, "Los emparejamientos deben incluir una vez a cada jugador inscrito.");
      const round: TournamentRound = { number: op.number, phase: "swiss", matches: buildMatches(op.number, op.pairings, true), confirmed: 0 };
      recount(round);
      raw.rounds.unshift(round);
      t.current_round = op.number;
      t.status = "swiss";
      break;
    }
    case "repair": {
      if (t.status !== "swiss") fail("Solo se pueden rehacer los emparejamientos de una ronda suiza en curso.");
      const cur = roundOf(t.current_round) ?? fail("No hay una ronda en curso.");
      const played = cur.matches.filter((m) => m.p2 !== null && !m.walkover && m.status !== "pending").length;
      if (played > 0) fail(`La ronda ${t.current_round} ya tiene resultados: solo se puede rehacer sin resultados.`);
      if (active.length < 2) fail("No quedan jugadores suficientes para emparejar.");
      checkEveryone(op.pairings, "Los emparejamientos deben incluir una vez a cada jugador activo.");
      cur.matches = buildMatches(cur.number, op.pairings, true);
      recount(cur);
      break;
    }
    case "result": {
      if (t.status !== "swiss" && t.status !== "top_cut") fail("El torneo no está en curso.");
      const r = roundOf(op.round) ?? fail("Esa ronda no existe.");
      const m = r.matches.find((x) => x.table === op.table) ?? fail("Esa mesa no existe.");
      if (m.p1.id !== op.p1) fail("La partida de esa mesa cambió: vuelve a cargar el torneo.");
      if (!m.p2) fail("Un bye no tiene resultado que confirmar.");
      if (op.p1Games === op.p2Games && r.phase === "top") fail("En el top no hay empates: la partida tiene que tener un ganador.");
      if (!isValidScore(op.p1Games, op.p2Games, t.best_of, r.phase)) fail(`Resultado no válido para Bo${t.best_of}.`);
      if (m.status === "confirmed") {
        if (m.walkover) fail("Una victoria por abandono no se corrige.");
        if (r.phase === "top" && r.number !== t.current_round) {
          fail("En el top solo se corrige la fase en curso: la siguiente ya se emparejó con este ganador.");
        }
        if (m.p1Games === op.p1Games && m.p2Games === op.p2Games) fail("Ese ya es el resultado de la partida.");
      }
      m.p1Games = op.p1Games;
      m.p2Games = op.p2Games;
      m.status = "confirmed";
      recount(r);
      advanceTop(raw);
      break;
    }
    case "drop": {
      if (t.status !== "swiss" && t.status !== "top_cut") {
        fail("Solo se puede retirar a un jugador con el torneo en curso (antes, quítalo de los inscritos).");
      }
      const reg = raw.registrations.find((r) => r.player.id === op.player && r.status === "confirmed")
        ?? fail("Ese jugador no está activo en el torneo.");
      reg.status = op.disqualify ? "disqualified" : "dropped";
      const cur = roundOf(t.current_round);
      if (cur) {
        for (const m of cur.matches) {
          if (m.status === "confirmed" || !m.p2 || (m.p1.id !== op.player && m.p2.id !== op.player)) continue;
          m.p1Games = m.p1.id === op.player ? 0 : win;
          m.p2Games = m.p2.id === op.player ? 0 : win;
          m.status = "confirmed";
          m.walkover = true;
        }
        recount(cur);
      }
      advanceTop(raw);
      break;
    }
    case "close_swiss": {
      if (t.status !== "swiss") fail("El torneo no está en la fase suiza.");
      if (t.current_round < (t.swiss_rounds ?? 0)) fail(`Faltan rondas suizas por jugar (van ${t.current_round} de ${t.swiss_rounds}).`);
      const pending = raw.rounds.flatMap((r) => r.matches).filter((m) => m.status !== "confirmed").length;
      if (pending > 0) fail(`Faltan ${pending} partidas por confirmar.`);
      op.ranking.forEach((pid, i) => {
        const reg = raw.registrations.find((r) => r.player.id === pid);
        if (reg) reg.swissPosition = i + 1;
      });
      if (raw.registrations.some((r) => r.status !== "waitlist" && r.swissPosition === null)) {
        fail("La clasificación no incluye a todos los inscritos.");
      }
      const top = t.top_cut ?? 0;
      if (top === 0) { finish(raw); break; }
      if (op.pairings.length !== top / 2) fail(`El top ${top} necesita ${top / 2} partidas.`);
      const ids = new Set(op.pairings.flatMap((p) => [p.p1, p.p2]).filter((id): id is string => !!id && active.includes(id)));
      if (ids.size !== top) fail(`El top ${top} necesita ${top} jugadores activos distintos.`);
      const n = t.current_round + 1;
      raw.rounds.unshift({ number: n, phase: "top", matches: buildMatches(n, op.pairings, false), confirmed: 0 });
      t.status = "top_cut";
      t.current_round = n;
      break;
    }
  }
  return raw;
}

/** Al confirmarse la ronda del top en curso, empareja la siguiente o cierra el torneo (advance_top). */
function advanceTop(raw: TournamentRaw) {
  const t = raw.tournament;
  if (t.status !== "top_cut") return;
  const r = raw.rounds.find((x) => x.number === t.current_round);
  if (!r || r.phase !== "top" || r.confirmed < r.matches.length) return;
  if (r.matches.length === 1) { finish(raw); return; }
  const winner = (m: TournamentMatch) => ((m.p1Games ?? 0) > (m.p2Games ?? 0) ? m.p1 : m.p2!);
  const byTable = new Map(r.matches.map((m) => [m.table, m]));
  const matches: TournamentMatch[] = [];
  for (const a of r.matches) {
    const b = byTable.get(a.table + 1);
    if (a.table % 2 !== 1 || !b) continue;
    const table = (a.table + 1) / 2;
    matches.push({
      id: `local-${r.number + 1}-${table}`, table, p1: winner(a), p2: winner(b),
      p1Games: null, p2Games: null, status: "pending", walkover: false,
    });
  }
  matches.sort((x, y) => x.table - y.table);
  raw.rounds.unshift({ number: r.number + 1, phase: "top", matches, confirmed: 0 });
  t.current_round = r.number + 1;
}

/** Posiciones finales (finish_tournament): campeón, finalista, semifinales… y luego el suizo. */
function finish(raw: TournamentRaw) {
  const top = raw.rounds.filter((r) => r.phase === "top");
  const last = Math.max(0, ...top.map((r) => r.number));
  const key = new Map<string, number>();
  for (const r of top) {
    for (const m of r.matches) {
      if (!m.p2 || m.status !== "confirmed") continue;
      const p1won = (m.p1Games ?? 0) > (m.p2Games ?? 0);
      key.set((p1won ? m.p2 : m.p1).id, last - r.number + 1);
      if (r.number === last) key.set((p1won ? m.p1 : m.p2).id, 0);
    }
  }
  const ranked = raw.registrations
    .filter((r) => r.status !== "waitlist")
    .map((r) => ({ r, k: key.get(r.player.id) ?? 1000, sp: r.swissPosition ?? 100000 }))
    .sort((a, b) => a.k - b.k || a.sp - b.sp);
  ranked.forEach(({ r }, i) => { r.finalPosition = i + 1; });
  raw.tournament.status = "finished";
}

/** Aplica una lista de operaciones en orden. */
export function applyOfflineOps(raw: TournamentRaw, ops: OfflineOpBody[]): TournamentRaw {
  return ops.reduce(applyOfflineOp, raw);
}
