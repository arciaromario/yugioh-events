import { computeStandings } from "./domain/standings";
import { pairFirstRound, pairSwissRound } from "./domain/swiss";
import { topCutPairings } from "./domain/topcut";
import type { TournamentView } from "./tournament";

/** Emparejamiento tal como lo reciben create_round, repair_round y close_swiss. */
export interface PairingInput {
  table: number;
  p1: string;
  p2: string | null;
}

type Plan<T> = T | { error: string };

const toInput = (p: { table: number; player1Id: string; player2Id: string | null }): PairingInput =>
  ({ table: p.table, p1: p.player1Id, p2: p.player2Id });

/** Resultados confirmados del suizo, hasta la ronda indicada (sin incluirla). */
function swissResults(view: TournamentView, beforeRound = Infinity) {
  return view.rounds
    .filter((r) => r.phase === "swiss" && r.number < beforeRound)
    .flatMap((r) => r.matches.filter((m) => m.status === "confirmed").map((m) => ({
      round: r.number, player1Id: m.p1.id, player2Id: m.p2?.id ?? null, player1Games: m.p1Games ?? 0, player2Games: m.p2Games ?? 0,
    })));
}

/**
 * Ronda que toca generar: la 1 al azar o la siguiente suiza por puntos (RF-14, RF-31).
 * La usan la gestión en línea y la gestión sin conexión (RF-166), así las dos emparejan igual.
 */
export function planNextRound(view: TournamentView): Plan<{ number: number; pairings: PairingInput[] }> {
  const { tournament: t, confirmed } = view;
  const playerIds = confirmed.map((r) => r.player.id);
  const number = t.status === "registration_closed" ? 1 : t.current_round + 1;
  if (t.status !== "registration_closed" && !view.canAdvance) return { error: "Ahora no se puede generar otra ronda." };
  const pairings = number === 1
    ? pairFirstRound(playerIds)
    : pairSwissRound(computeStandings(playerIds, swissResults(view)));
  return { number, pairings: pairings.map(toInput) };
}

/** Empareja de nuevo la ronda suiza en curso, sin resultados todavía (RF-18). */
export function planRepair(view: TournamentView): Plan<{ pairings: PairingInput[] }> {
  if (!view.current) return { error: "No hay una ronda en curso." };
  if (!view.canRepair) return { error: "La ronda ya tiene resultados: solo se puede rehacer sin resultados." };
  const { tournament: t, confirmed } = view;
  const playerIds = confirmed.map((r) => r.player.id);
  // Solo las rondas anteriores: la en curso se va a borrar.
  const pairings = t.current_round === 1
    ? pairFirstRound(playerIds)
    : pairSwissRound(computeStandings(playerIds, swissResults(view, t.current_round)));
  return { pairings: pairings.map(toInput) };
}

/**
 * Cierre del suizo (RF-17, RF-20): clasificación fija y, si hay top, la primera ronda
 * emparejada por posición (1-4, 2-3…).
 */
export function planCloseSwiss(view: TournamentView): Plan<{ ranking: string[]; pairings: PairingInput[]; top: number }> {
  if (!view.swissFinished) return { error: "La fase suiza aún no ha terminado." };
  const { tournament: t, standings, registrations, statusOf } = view;
  // Orden del suizo: la clasificación y, por si alguien no jugó, el resto al final.
  const ranking = standings.map((s) => s.playerId);
  for (const r of registrations) {
    if (r.status !== "waitlist" && !ranking.includes(r.player.id)) ranking.push(r.player.id);
  }
  const top = t.top_cut ?? 0;
  const eligible = ranking.filter((pid) => statusOf[pid] === "confirmed");
  if (top > eligible.length) {
    return { error: `Para un top ${top} hacen falta ${top} jugadores activos y quedan ${eligible.length}.` };
  }
  return { ranking, top, pairings: top ? topCutPairings(eligible, top).map(toInput) : [] };
}
