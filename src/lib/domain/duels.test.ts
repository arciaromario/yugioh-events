import { describe, expect, it } from "vitest";
import { duelPhase, eloLeftNote, expiresIn, isValidScore, outcome, scoreOptions, type DuelState } from "./duels";

const NOW = Date.parse("2026-12-03T12:00:00Z");
const base: DuelState = { status: "pending", fromId: "yugi", toId: "joey", expiresAt: "2026-12-05T12:00:00Z", match: null };

describe("duelos", () => {
  it("un reto pendiente es «recibido» para el retado y «enviado» para quien reta", () => {
    expect(duelPhase(base, "joey", NOW)).toBe("received");
    expect(duelPhase(base, "yugi", NOW)).toBe("sent");
  });

  it("un reto pendiente pasado de fecha ya está caducado aunque pg_cron no haya pasado", () => {
    expect(duelPhase({ ...base, expiresAt: "2026-12-03T11:59:00Z" }, "joey", NOW)).toBe("expired");
  });

  it("sigue el resultado de la partida una vez aceptado", () => {
    const acc = { ...base, status: "accepted" as const };
    expect(duelPhase({ ...acc, match: { status: "pending", reportedBy: null } }, "yugi", NOW)).toBe("to_report");
    const reported = { ...acc, match: { status: "reported" as const, reportedBy: "yugi" } };
    expect(duelPhase(reported, "yugi", NOW)).toBe("waiting");
    expect(duelPhase(reported, "joey", NOW)).toBe("to_confirm");
    expect(duelPhase(reported, "kaiba", NOW)).toBe("waiting");
    expect(duelPhase({ ...acc, match: { status: "disputed", reportedBy: "yugi" } }, "joey", NOW)).toBe("disputed");
    expect(duelPhase({ ...acc, match: { status: "confirmed", reportedBy: "yugi" } }, null, NOW)).toBe("done");
  });

  it("los retos cerrados mantienen su estado", () => {
    expect(duelPhase({ ...base, status: "declined" }, "yugi", NOW)).toBe("declined");
    expect(duelPhase({ ...base, status: "cancelled" }, "joey", NOW)).toBe("cancelled");
  });

  it("marcadores sin empates según el formato", () => {
    expect(scoreOptions(1)).toEqual([[1, 0], [0, 1]]);
    expect(scoreOptions(3)).toHaveLength(4);
    expect(isValidScore(3, 2, 1)).toBe(true);
    expect(isValidScore(3, 1, 1)).toBe(false);
    expect(isValidScore(3, 3, 0)).toBe(false);
    expect(isValidScore(1, 2, 0)).toBe(false);
    expect(outcome(1, 2)).toBe("perdiste 1-2");
  });

  it("cuenta el tiempo que le queda a un reto", () => {
    expect(expiresIn("2026-12-03T12:20:00Z", NOW)).toBe("caduca en 20 min");
    expect(expiresIn("2026-12-05T11:00:00Z", NOW)).toBe("caduca en 47 h");
    expect(expiresIn("2026-12-10T12:00:00Z", NOW)).toBe("caduca en 7 días");
    expect(expiresIn("2026-12-03T11:00:00Z", NOW)).toBe("caducado");
  });

  it("avisa cuando el duelo ya no contará para el Elo", () => {
    expect(eloLeftNote(3, 3, "Joey")).toBeNull();
    expect(eloLeftNote(1, 3, "Joey")).toMatch(/último/);
    expect(eloLeftNote(0, 3, "Joey")).toMatch(/no moverá el Elo/);
    expect(eloLeftNote(0, 0, "Joey")).toMatch(/no cuentan/);
  });
});
