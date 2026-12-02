/** Tipos y etiquetas en español del catálogo de cartas (servidor y cliente). */

export type CardKind = "monster" | "spell" | "trap";
export type BanStatus = "Forbidden" | "Limited" | "Semi-Limited";

/** Fila de `cards` tal como la devuelve search_cards (sin search_text). */
export interface Card {
  id: number;
  name: string;
  name_es: string | null;
  kind: CardKind;
  frame_type: string;
  type_line: string;
  is_extra: boolean;
  race: string | null;
  attribute: string | null;
  level: number | null;
  link_rating: number | null;
  link_markers: string[] | null;
  scale: number | null;
  atk: number | null;
  def: number | null;
  archetype: string | null;
  description: string;
  description_es: string | null;
  ban_tcg: BanStatus | null;
  tcg_date: string | null;
  image_ids: number[];
  ygoprodeck_url: string | null;
}

export const CARD_PAGE_SIZE = 30;

export const KIND_LABEL: Record<CardKind, string> = { monster: "Monstruo", spell: "Mágica", trap: "Trampa" };

export const FRAMES = [
  ["normal", "Normal"], ["effect", "Efecto"], ["ritual", "Ritual"], ["fusion", "Fusión"],
  ["synchro", "Sincronía"], ["xyz", "Xyz"], ["pendulum", "Péndulo"], ["link", "Link"],
] as const;

export const ATTRIBUTE_LABEL: Record<string, string> = {
  DARK: "Oscuridad", LIGHT: "Luz", EARTH: "Tierra", WATER: "Agua", FIRE: "Fuego", WIND: "Viento", DIVINE: "Divinidad",
};

export const RACE_LABEL: Record<string, string> = {
  Aqua: "Aqua", Beast: "Bestia", "Beast-Warrior": "Guerrero-Bestia", Cyberse: "Ciberso", Dinosaur: "Dinosaurio",
  "Divine-Beast": "Bestia Divina", Dragon: "Dragón", Fairy: "Hada", Fiend: "Demonio", Fish: "Pez", Illusion: "Ilusión",
  Insect: "Insecto", Machine: "Máquina", Plant: "Planta", Psychic: "Psíquico", Pyro: "Piro", Reptile: "Reptil",
  Rock: "Roca", "Sea Serpent": "Serpiente Marina", Spellcaster: "Lanzador de Conjuros", Thunder: "Trueno",
  Warrior: "Guerrero", "Winged Beast": "Bestia Alada", Wyrm: "Wyrm", Zombie: "Zombi", "Creator-God": "Dios Creador",
};

/** Subtipos de mágicas y trampas (YGOPRODeck los guarda en race). */
export const SPELL_TRAP_LABEL: Record<string, string> = {
  Normal: "Normal", "Quick-Play": "Juego Rápido", Continuous: "Continua", Equip: "Equipo",
  Field: "Campo", Ritual: "Ritual", Counter: "Contraefecto",
};
export const SPELL_TYPES = ["Normal", "Quick-Play", "Continuous", "Equip", "Field", "Ritual"];
export const TRAP_TYPES = ["Normal", "Continuous", "Counter"];

export const BAN_LABEL: Record<BanStatus | "Unlimited", string> = {
  Forbidden: "Prohibida", Limited: "Limitada", "Semi-Limited": "Semilimitada", Unlimited: "Sin límite",
};

export const SORTS = [
  ["relevance", "Relevancia"], ["name", "Nombre"], ["atk", "ATK"], ["def", "DEF"], ["level", "Nivel o rango"], ["new", "Más nuevas"],
] as const;
export type CardSort = (typeof SORTS)[number][0];

/** Línea de tipo en español: «Dragón / Efecto», «Mágica de Juego Rápido». */
export function typeLine(c: Pick<Card, "kind" | "race" | "frame_type">): string {
  if (c.kind !== "monster") {
    const sub = c.race && c.race !== "Normal" ? SPELL_TRAP_LABEL[c.race] ?? c.race : null;
    return sub ? `${KIND_LABEL[c.kind]} de ${sub}` : `${KIND_LABEL[c.kind]} Normal`;
  }
  const frames = c.frame_type.split("_").map((f) => FRAMES.find(([v]) => v === f)?.[1] ?? f);
  return [c.race ? RACE_LABEL[c.race] ?? c.race : null, ...frames].filter(Boolean).join(" / ");
}

/** ATK/DEF «?» se guarda como -1. */
export const statValue = (v: number | null) => (v == null ? null : v < 0 ? "?" : String(v));

/** Imagen re-hospedada: la sirve /api/carta-imagen, que la copia a Storage la primera vez. */
export const cardImage = (imageId: number, size: "small" | "big" = "small") =>
  `/api/carta-imagen/${imageId}${size === "big" ? "?size=big" : ""}`;

export const displayName = (c: Pick<Card, "name" | "name_es">) => c.name_es ?? c.name;
