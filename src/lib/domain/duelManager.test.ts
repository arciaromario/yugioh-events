import { describe, expect, it } from "vitest";
import { formatClock, parseAmount, replay, timerLeft, type ManagerEvent, type Side, type StampedEvent } from "./duelManager";

let id = 0;
const ev = (e: ManagerEvent, by: Side | null = null, at = ++id * 1000): StampedEvent => ({ id: ++id, at, by, e });
const one = (events: StampedEvent[], bestOf: 1 | 3 = 3) => replay(events, { bestOf, startLp: 8000, confirmsNeeded: 1 });
const two = (events: StampedEvent[], bestOf: 1 | 3 = 3) => replay(events, { bestOf, startLp: 8000, confirmsNeeded: 2 });

describe("LP", () => {
  it("suma y resta, sin bajar de 0", () => {
    const s = one([ev({ k: "lp", side: 0, delta: -1000 }), ev({ k: "lp", side: 1, delta: 500 }), ev({ k: "lp", side: 0, delta: -9000 })]);
    expect(s.lp).toEqual([0, 8500]);
    expect(s.log.map((l) => l.delta)).toEqual([-1000, 500, -7000]);
  });

  it("la mitad redondea hacia arriba", () => {
    const s = one([ev({ k: "lp", side: 0, delta: -3975 }), ev({ k: "half", side: 0 })]);
    expect(s.lp[0]).toBe(2013);
  });

  it("deshacer y rehacer; un cambio nuevo borra lo rehacible", () => {
    let s = one([ev({ k: "lp", side: 0, delta: -100 }), ev({ k: "lp", side: 0, delta: -500 }), ev({ k: "undo" })]);
    expect(s.lp[0]).toBe(7900);
    expect(s.canRedo).toBe(true);
    s = one([ev({ k: "lp", side: 0, delta: -100 }), ev({ k: "undo" }), ev({ k: "redo" })]);
    expect(s.lp[0]).toBe(7900);
    s = one([ev({ k: "lp", side: 0, delta: -100 }), ev({ k: "undo" }), ev({ k: "lp", side: 1, delta: -100 }), ev({ k: "redo" })]);
    expect(s.lp).toEqual([8000, 7900]);
  });
});

describe("partidas", () => {
  it("0 LP propone ganador; con un móvil basta una confirmación y empieza la siguiente", () => {
    let s = one([ev({ k: "lp", side: 1, delta: -8000 })]);
    expect(s.proposal).toEqual({ winner: 0, reason: "lp" });
    s = one([ev({ k: "lp", side: 1, delta: -8000 }), ev({ k: "turn", delta: 1 }), ev({ k: "game_confirm", game: 0, winner: 0 })]);
    expect(s.score).toEqual([1, 0]);
    expect(s.lp).toEqual([8000, 8000]);
    expect(s.turn).toBe(1);
    expect(s.proposal).toBeNull();
  });

  it("con dos móviles hacen falta las dos confirmaciones con el mismo ganador", () => {
    const base = [ev({ k: "surrender", side: 0 }, 0)];
    let s = two([...base, ev({ k: "game_confirm", game: 0, winner: 1 }, 0)]);
    expect(s.score).toEqual([0, 0]);
    expect(s.confirms).toEqual([1, null]);
    s = two([...base, ev({ k: "game_confirm", game: 0, winner: 1 }, 0), ev({ k: "game_confirm", game: 0, winner: 1 }, 1)]);
    expect(s.score).toEqual([0, 1]);
  });

  it("anular la propuesta limpia rendición y confirmaciones", () => {
    const s = two([ev({ k: "surrender", side: 0 }, 0), ev({ k: "game_confirm", game: 0, winner: 1 }, 1), ev({ k: "game_cancel", game: 0 }, 0)]);
    expect(s.proposal).toBeNull();
    expect(s.confirms).toEqual([null, null]);
  });

  it("Bo3 termina al llegar a 2 y deja de aceptar cambios", () => {
    const win = (g: number, w: Side) => [ev({ k: "surrender", side: w === 0 ? 1 : 0 }), ev({ k: "game_confirm", game: g, winner: w })];
    const s = one([...win(0, 0), ...win(1, 1), ...win(2, 0), ev({ k: "lp", side: 0, delta: -100 })]);
    expect(s.score).toEqual([2, 1]);
    expect(s.winner).toBe(0);
    expect(s.games).toHaveLength(3);
    expect(s.canUndo).toBe(false);
  });

  it("Bo1 termina con una partida; una confirmación de otra partida se ignora", () => {
    const s = one([ev({ k: "game_confirm", game: 3, winner: 1 }), ev({ k: "game_confirm", game: 0, winner: 1 })], 1);
    expect(s.winner).toBe(1);
    expect(s.score).toEqual([0, 1]);
  });

  it("el guardado automático es de cada jugador", () => {
    const s = two([ev({ k: "autosave", on: true }, 0), ev({ k: "autosave", on: true }, 1), ev({ k: "autosave", on: false }, 1)]);
    expect(s.autosave).toEqual([true, false]);
  });
});

describe("mesa", () => {
  it("turnos nunca bajan de 1; moneda, dado y quién empieza", () => {
    const s = one([ev({ k: "turn", delta: -1 }), ev({ k: "turn", delta: 1 }), ev({ k: "coin", result: "cruz" }), ev({ k: "dice", result: 4 }), ev({ k: "first", side: 1 })]);
    expect(s.turn).toBe(2);
    expect(s.coin?.result).toBe("cruz");
    expect(s.dice?.result).toBe(4);
    expect(s.first).toBe(1);
  });

  it("temporizador: arranca, pausa y sigue", () => {
    const s = one([
      { id: 1, at: 0, by: null, e: { k: "timer", action: "reset", minutes: 1 } },
      { id: 2, at: 1000, by: null, e: { k: "timer", action: "start" } },
      { id: 3, at: 21_000, by: null, e: { k: "timer", action: "pause" } },
      { id: 4, at: 50_000, by: null, e: { k: "timer", action: "start" } },
    ]);
    expect(timerLeft(s.timer, 60_000)).toBe(30_000);
    expect(formatClock(30_000)).toBe("0:30");
    expect(formatClock(-12_000)).toBe("-0:12");
  });

  it("lee cantidades escritas a mano", () => {
    expect(parseAmount("1.500")).toBe(1500);
    expect(parseAmount("-800")).toBe(-800);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});
