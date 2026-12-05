import { describe, expect, it } from "vitest";
import { eloChange, expectedScore, replayElo } from "./elo";
import { recommendFormat, validateFormatTable } from "./format";
import { computeStandings } from "./standings";
import { pairFirstRound, pairSwissRound } from "./swiss";
import { bracketSeeds, topCutPairings } from "./topcut";
import { isValidScore, scoreOptions, type MatchResult } from "./results";

const veteran = (rating: number) => ({ rating, matchesPlayed: 50 });

describe("elo", () => {
  it("da +16 entre iguales y -16 al perdedor", () => {
    expect(eloChange(veteran(1500), veteran(1500), 1)).toEqual({ deltaA: 16, deltaB: -16 });
  });
  it("premia más la sorpresa", () => {
    expect(eloChange(veteran(1400), veteran(1600), 1).deltaA).toBe(24);
    expect(eloChange(veteran(1600), veteran(1400), 1).deltaA).toBe(8);
  });
  it("usa K provisional en las primeras partidas", () => {
    expect(eloChange({ rating: 1500, matchesPlayed: 0 }, veteran(1500), 1).deltaA).toBe(20);
  });
  it("empate entre iguales no mueve el Elo", () => {
    expect(eloChange(veteran(1500), veteran(1500), 0.5)).toEqual({ deltaA: 0, deltaB: 0 });
    expect(expectedScore(1500, 1500)).toBe(0.5);
  });
});

describe("replayElo (temporadas)", () => {
  it("encadena las partidas igual que eloChange y lleva el máximo y las partidas", () => {
    const { state, deltas } = replayElo([
      { player1Id: "a", player2Id: "b", score1: 1 },
      { player1Id: "a", player2Id: "c", score1: 0 },
    ]);
    // a: 1500 vs 1500 gana con K=40 (provisional) → +20; luego 1520 vs 1500 pierde
    const second = eloChange({ rating: 1520, matchesPlayed: 1 }, { rating: 1500, matchesPlayed: 0 }, 0);
    expect(deltas[0]).toEqual({ a: 20, b: -20 });
    expect(state.get("a")).toEqual({ rating: 1520 + second.deltaA, peak: 1520, matchesPlayed: 2 });
    expect(state.get("c")?.rating).toBe(1500 + second.deltaB);
  });
  it("sin partidas no hay nadie", () => {
    expect(replayElo([]).state.size).toBe(0);
  });
});

describe("formato", () => {
  it("sigue la tabla del MVP", () => {
    expect(recommendFormat(6)).toEqual({ swissRounds: 3, topCut: 2 });
    expect(recommendFormat(9)).toEqual({ swissRounds: 4, topCut: 4 });
    expect(recommendFormat(16)).toEqual({ swissRounds: 5, topCut: 8 });
    expect(recommendFormat(30)).toEqual({ swissRounds: 6, topCut: 8 });
    expect(recommendFormat(45)).toEqual({ swissRounds: 6, topCut: 16 });
    expect(() => recommendFormat(3)).toThrow();
  });
  it("usa la tabla de la configuración y nunca da un top mayor que los inscritos", () => {
    const table = [{ max: 10, rounds: 2, top: 8 as const }, { max: 64, rounds: 7, top: 16 as const }];
    expect(recommendFormat(5, table)).toEqual({ swissRounds: 2, topCut: 4 });
    expect(recommendFormat(20, table)).toEqual({ swissRounds: 7, topCut: 16 });
  });
  it("valida la tabla editada", () => {
    expect(validateFormatTable([{ max: 64, rounds: 5, top: 8 }])).toBeNull();
    expect(validateFormatTable([{ max: 12, rounds: 4, top: 4 }])).toMatch(/última fila/);
    expect(validateFormatTable([{ max: 12, rounds: 4, top: 4 }, { max: 10, rounds: 5, top: 8 }])).toMatch(/mayor que el anterior/);
    expect(validateFormatTable([{ max: 64, rounds: 0, top: 8 }])).toMatch(/rondas/);
    expect(validateFormatTable([{ max: 64, rounds: 3, top: 3 as 2 }])).toMatch(/top/);
  });
});

describe("top cut", () => {
  it("cruza por posición", () => {
    expect(bracketSeeds(4)).toEqual([[1, 4], [2, 3]]);
    expect(bracketSeeds(8)).toEqual([[1, 8], [4, 5], [2, 7], [3, 6]]);
    expect(topCutPairings(["a", "b", "c", "d", "e"], 4).map((p) => [p.player1Id, p.player2Id]))
      .toEqual([["a", "d"], ["b", "c"]]);
  });
});

describe("suizo", () => {
  const players = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"];

  it("ronda 1 empareja a todos y da un bye con número impar", () => {
    const r = pairFirstRound(players, () => 0.42);
    const ids = r.flatMap((p) => [p.player1Id, p.player2Id]).filter(Boolean);
    expect(new Set(ids).size).toBe(7);
    expect(r.filter((p) => p.player2Id === null)).toHaveLength(1);
  });

  it("3 rondas sin revanchas ni byes repetidos, con desempates", () => {
    const matches: MatchResult[] = [];
    let pairings = pairFirstRound(players, () => 0.3);
    for (let round = 1; round <= 3; round++) {
      for (const p of pairings) {
        // gana siempre el jugador con id menor
        const p1wins = p.player2Id === null || p.player1Id < p.player2Id;
        matches.push({ round, player1Id: p.player1Id, player2Id: p.player2Id,
          player1Games: p1wins ? 2 : 1, player2Games: p1wins ? 1 : 2 });
      }
      if (round < 3) pairings = pairSwissRound(computeStandings(players, matches));
    }
    const seen = new Set<string>();
    const byes = new Set<string>();
    for (const m of matches) {
      if (m.player2Id === null) {
        expect(byes.has(m.player1Id)).toBe(false);
        byes.add(m.player1Id);
        continue;
      }
      const key = [m.player1Id, m.player2Id].sort().join("-");
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    const standings = computeStandings(players, matches);
    expect(standings[0].playerId).toBe("p1");
    expect(standings[0].points).toBe(9);
    for (let i = 1; i < standings.length; i++) {
      expect(standings[i - 1].points).toBeGreaterThanOrEqual(standings[i].points);
    }
  });
});

describe("empates en torneo", () => {
  it("victoria 3 puntos; empate y derrota 0", () => {
    const st = computeStandings(["a", "b", "c", "d"], [
      { round: 1, player1Id: "a", player2Id: "b", player1Games: 1, player2Games: 1 },
      { round: 1, player1Id: "c", player2Id: "d", player1Games: 2, player2Games: 0 },
    ]);
    const by = Object.fromEntries(st.map((s) => [s.playerId, s]));
    expect(by.c.points).toBe(3);
    expect([by.a.points, by.b.points, by.d.points]).toEqual([0, 0, 0]);
    expect(by.a.draws).toBe(1);
    expect(st[0].playerId).toBe("c");
  });

  it("marcadores válidos: empate solo en el suizo", () => {
    expect(isValidScore(1, 1, 3, "swiss")).toBe(true);
    expect(isValidScore(0, 0, 3, "swiss")).toBe(true);
    expect(isValidScore(0, 0, 1, "swiss")).toBe(true);
    expect(isValidScore(2, 2, 3, "swiss")).toBe(false);
    expect(isValidScore(1, 1, 3, "top")).toBe(false);
    expect(isValidScore(2, 1, 3, "top")).toBe(true);
    expect(isValidScore(3, 0, 3, "swiss")).toBe(false);
    expect(scoreOptions(3, "swiss")).toEqual([[2, 0], [2, 1], [1, 2], [0, 2], [1, 1]]);
    expect(scoreOptions(1, "swiss")).toEqual([[1, 0], [0, 1], [0, 0]]);
    expect(scoreOptions(3, "top")).toEqual([[2, 0], [2, 1], [1, 2], [0, 2]]);
    expect(scoreOptions(1, "top")).toEqual([[1, 0], [0, 1]]);
    // Todo lo que se ofrece es un marcador válido para su fase.
    for (const bo of [1, 3]) for (const ph of ["swiss", "top"] as const) {
      for (const [a, b] of scoreOptions(bo, ph)) expect(isValidScore(a, b, bo, ph)).toBe(true);
    }
  });
});
