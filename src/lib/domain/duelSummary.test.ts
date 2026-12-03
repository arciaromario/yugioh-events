import { describe, expect, it } from "vitest";
import { replay, type ManagerEvent, type StampedEvent } from "./duelManager";
import { MAX_POINTS, buildSummary, formatDuration, keyMoments, matchesScore, parseSummary } from "./duelSummary";

let id = 0;
const at = (ms: number, e: ManagerEvent): StampedEvent => ({ id: ++id, at: ms, by: null, e });
const state = (events: StampedEvent[]) => replay(events, { bestOf: 3, startLp: 8000, confirmsNeeded: 1 });

// Partida 1: el lado 0 va perdiendo 1000-8000 y remonta. Partida 2: gana el lado 0 de un golpe.
const duel = [
  at(0, { k: "lp", side: 0, delta: -7000 }),
  at(60_000, { k: "lp", side: 1, delta: -2500 }),
  at(120_000, { k: "lp", side: 1, delta: -5500 }),
  at(180_000, { k: "game_confirm", game: 0, winner: 0 }),
  at(240_000, { k: "turn", delta: 1 }),
  at(300_000, { k: "lp", side: 1, delta: -8000 }),
  at(360_000, { k: "game_confirm", game: 1, winner: 0 }),
];

describe("resumen del duelo", () => {
  it("guarda duración, turnos y LP de cada partida", () => {
    const s = buildSummary(state(duel))!;
    expect(s.ms).toBe(360_000);
    expect(s.games).toHaveLength(2);
    expect(s.games[0].points).toEqual([[0, 8000, 8000], [0, 1000, 8000], [60_000, 1000, 5500], [120_000, 1000, 0]]);
    expect(s.games[1].ms).toBe(120_000);
    expect(s.games[1].turns).toBe(2);
    expect(parseSummary(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(matchesScore(s, 2, 0)).toBe(true);
    expect(matchesScore(s, 2, 1)).toBe(false);
  });

  it("sin ganador no hay resumen", () => {
    expect(buildSummary(state(duel.slice(0, 4)))).toBeNull();
  });

  it("momentos clave: mayor golpe y remontada", () => {
    const m = keyMoments(buildSummary(state(duel))!);
    expect(m.biggestHit).toEqual({ side: 1, amount: 8000, game: 1 });
    expect(m.comebacks).toEqual([{ game: 0, side: 0, deficit: 7000 }]);
    expect(m.longestGame).toEqual({ game: 0, ms: 180_000 });
  });

  it("reduce las partidas muy largas", () => {
    const many = Array.from({ length: 400 }, (_, i) => at(i * 1000, { k: "lp", side: (i % 2) as 0 | 1, delta: -10 }));
    const s = buildSummary(state([...many, at(500_000, { k: "surrender", side: 1 }), at(500_001, { k: "game_confirm", game: 0, winner: 0 }),
      at(500_002, { k: "surrender", side: 1 }), at(500_003, { k: "game_confirm", game: 1, winner: 0 })]))!;
    expect(s.games[0].points).toHaveLength(MAX_POINTS);
    expect(s.games[0].points.at(-1)).toEqual([399_000, 6000, 6000]);
  });

  it("rechaza resúmenes mal formados y formatea la duración", () => {
    expect(parseSummary({ v: 2 })).toBeNull();
    expect(parseSummary({ v: 1, startLp: 8000, ms: 1, games: [{ winner: 2, turns: 1, ms: 1, points: [[0, 1, 1]] }] })).toBeNull();
    expect(formatDuration(20_000)).toBe("menos de 1 min");
    expect(formatDuration(12 * 60_000)).toBe("12 min");
    expect(formatDuration(65 * 60_000)).toBe("1 h 05 min");
  });
});
