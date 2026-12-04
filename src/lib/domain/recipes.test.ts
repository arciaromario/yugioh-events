import { describe, expect, it } from "vitest";
import {
  changeCounts, diffVersions, formatPercent, isRecipeTag, kindSplit, levelCurve, openingOdds, parseGuide, parseInline,
} from "./recipes";

describe("versiones", () => {
  it("dice qué cartas entran y salen", () => {
    const v1 = [{ card_id: 1, zone: "main" as const, quantity: 3 }, { card_id: 2, zone: "main" as const, quantity: 2 }, { card_id: 9, zone: "side" as const, quantity: 1 }];
    const v2 = [{ card_id: 1, zone: "main" as const, quantity: 1 }, { card_id: 3, zone: "main" as const, quantity: 2 }, { card_id: 9, zone: "side" as const, quantity: 1 }];
    const d = diffVersions(v1, v2);
    expect(d).toEqual([
      { card_id: 3, zone: "main", delta: 2 },
      { card_id: 1, zone: "main", delta: -2 },
      { card_id: 2, zone: "main", delta: -2 },
    ]);
    expect(changeCounts(d)).toEqual({ added: 2, removed: 4 });
    expect(diffVersions(v1, v1)).toEqual([]);
  });

  it("solo acepta las etiquetas de la lista", () => {
    expect(isRecipeTag("competitivo")).toBe(true);
    expect(isRecipeTag("meta")).toBe(false);
  });
});

describe("estadísticas", () => {
  const m = (level: number | null, quantity: number, link: number | null = null) => ({ quantity, card: { kind: "monster" as const, level, link_rating: link } });
  const main = [m(4, 3), m(4, 2), m(1, 3), m(8, 1), m(null, 1, 2), { quantity: 3, card: { kind: "spell" as const, level: null, link_rating: null } }];

  it("reparto y curva de niveles", () => {
    expect(kindSplit(main)).toEqual({ monster: 10, spell: 3, trap: 0 });
    expect(levelCurve(main)).toEqual([{ level: 1, count: 3 }, { level: 4, count: 5 }, { level: 8, count: 1 }]);
  });

  it("probabilidad de abrir al menos una copia", () => {
    // Valores conocidos para 40 cartas y mano de 5.
    expect(openingOdds(40, 3)).toBeCloseTo(0.3376, 4);
    expect(openingOdds(40, 1)).toBeCloseTo(0.125, 4);
    expect(openingOdds(60, 3)).toBeCloseTo(0.2333, 4);
    expect(openingOdds(40, 0)).toBe(0);
    expect(openingOdds(4, 1)).toBe(1);
    expect(formatPercent(0.33755)).toBe("33,8 %");
  });
});

describe("guía", () => {
  it("negrita y cursiva sin HTML", () => {
    expect(parseInline("Usa **Ash** en *su* turno <b>")).toEqual([
      { t: "text", v: "Usa " }, { t: "bold", v: "Ash" }, { t: "text", v: " en " }, { t: "italic", v: "su" }, { t: "text", v: " turno <b>" },
    ]);
    expect(parseInline("**sin cerrar")).toEqual([{ t: "text", v: "**sin cerrar" }]);
  });

  it("títulos, párrafos y listas", () => {
    const g = parseGuide("## Combo\nNormal Summon\ny busca.\n\n- Paso 1\n- Paso **2**\nDespués\n");
    expect(g.map((b) => b.type)).toEqual(["heading", "paragraph", "list", "paragraph"]);
    expect(g[1]).toEqual({ type: "paragraph", text: [{ t: "text", v: "Normal Summon y busca." }] });
    expect(g[2]).toEqual({ type: "list", items: [[{ t: "text", v: "Paso 1" }], [{ t: "text", v: "Paso " }, { t: "bold", v: "2" }]] });
  });
});
