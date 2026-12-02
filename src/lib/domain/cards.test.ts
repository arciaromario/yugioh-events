import { describe, expect, it } from "vitest";
import { indexSpanish, isTcgPlayable, maxCopies, normalizeSearch, searchText, toCardRow, type YgoCard } from "./cards";

const tcg = [{ formats: ["TCG", "OCG"], tcg_date: "2002-03-08" }];

const darkMagician: YgoCard = {
  id: 46986414, name: "Dark Magician", type: "Normal Monster", humanReadableCardType: "Normal Monster",
  frameType: "normal", desc: "The ultimate wizard in terms of attack and defense.", race: "Spellcaster",
  attribute: "DARK", level: 7, atk: 2500, def: 2100, archetype: "Dark Magician",
  card_images: [{ id: 46986414 }, { id: 36996508 }], misc_info: tcg,
};

const spanish = indexSpanish([
  { password: 46986414, name: { en: "Dark Magician", es: "Mago Oscuro" }, text: { es: "El más grande de los magos." } },
  { password: 16178681, name: { en: "Odd-Eyes Pendulum Dragon", es: "Dragón de Péndulo de Ojos Anómalos" },
    text: { es: "Daño doble." }, pendulum_effect: { es: "Reduce a 0." } },
  { password: 99, name: { en: "Sin traducción" } },
]);

describe("cartas", () => {
  it("normaliza acentos, mayúsculas y signos para buscar", () => {
    expect(normalizeSearch("Dragón Blanco de Ojos Azules")).toBe("dragon blanco de ojos azules");
    expect(normalizeSearch("Blue-Eyes  White Dragon!")).toBe("blue eyes white dragon");
    expect(searchText("Dark Magician", "Mago Oscuro")).toBe("|dark magician|mago oscuro|");
    expect(searchText("Raigeki", "Raigeki")).toBe("|raigeki|");
  });

  it("toma el nombre y el texto en español por passcode", () => {
    const row = toCardRow(darkMagician, spanish);
    expect(row).toMatchObject({
      id: 46986414, name_es: "Mago Oscuro", description_es: "El más grande de los magos.",
      kind: "monster", is_extra: false, level: 7, ban_tcg: null, tcg_date: "2002-03-08",
      image_ids: [46986414, 36996508],
    });
  });

  it("encuentra el español por nombre si el passcode es de otra ilustración y une el efecto de péndulo", () => {
    const row = toCardRow({ id: 16178683, name: "Odd-Eyes Pendulum Dragon", type: "Pendulum Effect Monster",
      frameType: "effect_pendulum", desc: "", scale: 4, level: 7, misc_info: tcg }, spanish);
    expect(row.name_es).toBe("Dragón de Péndulo de Ojos Anómalos");
    expect(row.description_es).toBe("[ Efecto de Péndulo ]\nReduce a 0.\n[ Efecto de monstruo ]\nDaño doble.");
    expect(row.image_ids).toEqual([16178683]);
  });

  it("clasifica mágicas, trampas y el Extra Deck, y lee la banlist TCG", () => {
    const base = { name: "X", type: "", desc: "", misc_info: tcg };
    expect(toCardRow({ ...base, id: 1, frameType: "spell", race: "Quick-Play" }, spanish)).toMatchObject({ kind: "spell", race: "Quick-Play", name_es: null });
    expect(toCardRow({ ...base, id: 2, frameType: "trap", race: "" }, spanish).race).toBeNull();
    expect(toCardRow({ ...base, id: 3, frameType: "xyz_pendulum" }, spanish).is_extra).toBe(true);
    expect(toCardRow({ ...base, id: 4, frameType: "link", banlist_info: { ban_tcg: "Limited" } }, spanish).ban_tcg).toBe("Limited");
    expect(toCardRow({ ...base, id: 5, frameType: "effect", banlist_info: {} }, spanish).ban_tcg).toBeNull();
  });

  it("deja fuera Skills, fichas, el comodín «???» y cartas que no son TCG", () => {
    expect(isTcgPlayable(darkMagician)).toBe(true);
    expect(isTcgPlayable({ ...darkMagician, frameType: "skill" })).toBe(false);
    expect(isTcgPlayable({ ...darkMagician, frameType: "token" })).toBe(false);
    expect(isTcgPlayable({ ...darkMagician, name: "???" })).toBe(false);
    expect(isTcgPlayable({ ...darkMagician, misc_info: [{ formats: ["OCG"] }] })).toBe(false);
  });

  it("copias permitidas según la banlist", () => {
    expect([maxCopies(null), maxCopies("Semi-Limited"), maxCopies("Limited"), maxCopies("Forbidden")]).toEqual([3, 2, 1, 0]);
  });
});
