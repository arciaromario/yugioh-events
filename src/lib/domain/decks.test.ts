import { describe, expect, it } from "vitest";
import { groupByKind, parseYdk, toYdk, ydkSize } from "./decks";

describe("decks", () => {
  it("lee un .ydk con comentarios, mayúsculas y saltos de Windows", () => {
    const deck = parseYdk("#created by someone\r\n#main\r\n46986420\r\n46986420\r\n#EXTRA\r\n5043010\r\n!side\r\n55144522\r\n  \r\nbasura\r\n");
    expect(deck).toEqual({ main: [46986420, 46986420], extra: [5043010], side: [55144522] });
    expect(ydkSize(deck)).toBe(4);
  });

  it("ignora passcodes antes de la primera sección", () => {
    expect(parseYdk("123\n#main\n456\n")).toEqual({ main: [456], extra: [], side: [] });
  });

  it("escribe un .ydk que se puede volver a leer", () => {
    const ydk = toYdk([
      { card_id: 46986420, zone: "main", quantity: 3 },
      { card_id: 5043010, zone: "extra", quantity: 1 },
      { card_id: 55144522, zone: "side", quantity: 2 },
    ]);
    expect(ydk.startsWith("#created by Yugioh Events\n#main\n46986420\n46986420\n46986420\n#extra\n5043010\n!side\n")).toBe(true);
    expect(parseYdk(ydk)).toEqual({ main: [46986420, 46986420, 46986420], extra: [5043010], side: [55144522, 55144522] });
  });

  it("agrupa por tipo en orden y cuenta copias", () => {
    const e = (kind: "monster" | "spell" | "trap", name: string, quantity: number) => ({ quantity, card: { kind, name, name_es: null } });
    const groups = groupByKind([e("trap", "Mirror Force", 1), e("monster", "Kuriboh", 2), e("monster", "Dark Magician", 3)]);
    expect(groups.map((g) => [g.kind, g.count, g.items.map((i) => i.card.name)])).toEqual([
      ["monster", 5, ["Dark Magician", "Kuriboh"]],
      ["trap", 1, ["Mirror Force"]],
    ]);
  });
});
