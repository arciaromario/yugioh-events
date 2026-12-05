import { describe, expect, it } from "vitest";
import { buildTournamentView, type TournamentRaw } from "../tournament";
import { planCloseSwiss, planNextRound, planRepair } from "../tournament-plan";
import type { Tournament } from "../types";
import { applyOfflineOp, applyOfflineOps, OfflineOpError, type OfflineOpBody } from "./offlineTournament";

function base(players: number, top = 4, rounds = 3): TournamentRaw {
  const tournament: Tournament = {
    id: "t1", name: "Prueba", starts_at: "2026-12-05T10:00:00Z", location: null, game_format: "Avanzado", best_of: 3,
    capacity: 16, registration_deadline: "2026-12-05T09:00:00Z", description: null, status: "registration_closed",
    swiss_rounds: rounds, top_cut: top, current_round: 0,
  };
  const registrations = Array.from({ length: players }, (_, i) => ({
    player: { id: `p${i + 1}`, alias: `Jugador ${i + 1}`, avatar_url: null, elo: 1500 },
    status: "confirmed" as const, deck: null, swissPosition: null, finalPosition: null,
  }));
  return { tournament, registrations, rounds: [] };
}

/** Confirma todas las partidas abiertas de la ronda en curso: gana siempre el jugador 1. */
function playRound(raw: TournamentRaw): TournamentRaw {
  const cur = raw.rounds.find((r) => r.number === raw.tournament.current_round)!;
  const ops: OfflineOpBody[] = cur.matches.filter((m) => m.status !== "confirmed")
    .map((m) => ({ kind: "result", round: cur.number, table: m.table, p1: m.p1.id, p1Games: 2, p2Games: 1 }));
  return applyOfflineOps(raw, ops);
}

function nextRound(raw: TournamentRaw): TournamentRaw {
  const plan = planNextRound(buildTournamentView(raw));
  if ("error" in plan) throw new Error(plan.error);
  return applyOfflineOp(raw, { kind: "round", ...plan });
}

describe("torneo sin conexión", () => {
  it("juega un torneo entero: suizo, top 4 y posiciones finales", () => {
    let raw = nextRound(base(7));
    expect(raw.tournament.status).toBe("swiss");
    // 7 jugadores: un bye ya confirmado como 2-0.
    const bye = raw.rounds[0].matches.find((m) => !m.p2)!;
    expect([bye.status, bye.p1Games, bye.p2Games]).toEqual(["confirmed", 2, 0]);

    raw = playRound(raw);
    raw = nextRound(raw);
    raw = playRound(raw);
    raw = nextRound(raw);
    raw = playRound(raw);
    let view = buildTournamentView(raw);
    expect(view.swissFinished).toBe(true);

    const close = planCloseSwiss(view);
    if ("error" in close) throw new Error(close.error);
    raw = applyOfflineOp(raw, { kind: "close_swiss", ranking: close.ranking, pairings: close.pairings });
    expect(raw.tournament.status).toBe("top_cut");
    expect(raw.rounds[0].matches.map((m) => [m.p1.id, m.p2?.id])).toEqual(
      [[close.ranking[0], close.ranking[3]], [close.ranking[1], close.ranking[2]]],
    );

    // Semifinales: al confirmarlas se empareja la final sola.
    raw = playRound(raw);
    expect(raw.rounds[0].matches).toHaveLength(1);
    expect(raw.rounds[0].matches[0].p1.id).toBe(close.ranking[0]);
    expect(raw.rounds[0].matches[0].p2?.id).toBe(close.ranking[1]);

    raw = playRound(raw);
    view = buildTournamentView(raw);
    expect(raw.tournament.status).toBe("finished");
    expect(view.finalStandings.map((r) => r.player.id).slice(0, 4))
      .toEqual([close.ranking[0], close.ranking[1], close.ranking[2], close.ranking[3]]);
    expect(view.finalStandings).toHaveLength(7);
  });

  it("corrige un resultado y no deja repetirlo", () => {
    let raw = nextRound(base(4));
    raw = playRound(raw);
    const m = raw.rounds[0].matches[0];
    raw = applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: m.p1.id, p1Games: 0, p2Games: 2 });
    expect(raw.rounds[0].matches[0].p2Games).toBe(2);
    expect(() => applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: m.p1.id, p1Games: 0, p2Games: 2 }))
      .toThrow("Ese ya es el resultado");
  });

  it("retirar da la partida abierta al rival por abandono", () => {
    let raw = nextRound(base(4));
    const m = raw.rounds[0].matches[0];
    raw = applyOfflineOp(raw, { kind: "drop", player: m.p2!.id, disqualify: false });
    const after = raw.rounds[0].matches[0];
    expect([after.status, after.walkover, after.p1Games, after.p2Games]).toEqual(["confirmed", true, 2, 0]);
    expect(raw.registrations.find((r) => r.player.id === m.p2!.id)?.status).toBe("dropped");
  });

  it("rehace la ronda solo sin resultados", () => {
    let raw = nextRound(base(6));
    const plan = planRepair(buildTournamentView(raw));
    if ("error" in plan) throw new Error(plan.error);
    raw = applyOfflineOp(raw, { kind: "repair", pairings: plan.pairings });
    expect(raw.rounds).toHaveLength(1);
    raw = playRound(raw);
    expect(() => applyOfflineOp(raw, { kind: "repair", pairings: plan.pairings })).toThrow(OfflineOpError);
  });

  it("rechaza resultados no válidos y no modifica los datos recibidos", () => {
    const raw = nextRound(base(4));
    const m = raw.rounds[0].matches[0];
    expect(() => applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: m.p1.id, p1Games: 2, p2Games: 2 })).toThrow("Bo3");
    expect(() => applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: m.p1.id, p1Games: 3, p2Games: 0 })).toThrow("Bo3");
    expect(() => applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: "otro", p1Games: 2, p2Games: 0 })).toThrow("cambió");
    applyOfflineOp(raw, { kind: "result", round: 1, table: m.table, p1: m.p1.id, p1Games: 2, p2Games: 0 });
    expect(raw.rounds[0].matches[0].status).toBe("pending");
  });

  it("en el suizo acepta el empate 1-1 y no da puntos a nadie", () => {
    const start = nextRound(base(4));
    const first = start.rounds[0].matches.find((x) => x.p2)!;
    const raw = applyOfflineOp(start, { kind: "result", round: 1, table: first.table, p1: first.p1.id, p1Games: 1, p2Games: 1 });
    const m = raw.rounds[0].matches.find((x) => x.table === first.table)!;
    expect(m.status).toBe("confirmed");
    const view = buildTournamentView(raw);
    for (const id of [m.p1.id, m.p2!.id]) {
      const s = view.standings.find((x) => x.playerId === id)!;
      expect(s.draws).toBe(1);
      expect(s.points).toBe(0);
    }
  });

  it("sin top, cerrar el suizo finaliza con sus posiciones", () => {
    let raw = nextRound(base(4, 0, 1));
    raw = playRound(raw);
    const close = planCloseSwiss(buildTournamentView(raw));
    if ("error" in close) throw new Error(close.error);
    raw = applyOfflineOp(raw, { kind: "close_swiss", ranking: close.ranking, pairings: [] });
    expect(raw.tournament.status).toBe("finished");
    expect(buildTournamentView(raw).finalStandings.map((r) => r.player.id)).toEqual(close.ranking);
  });
});
