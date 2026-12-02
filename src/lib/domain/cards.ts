/**
 * Catálogo de cartas: convierte los datos de YGOPRODeck (estadísticas, banlist,
 * imágenes) y de YAML Yugi (nombre y texto oficiales en español) en filas de la
 * tabla `cards`. Lógica pura: la usan el script de sincronización y los tests.
 */

/** Carta tal como la devuelve cardinfo.php?misc=yes (solo los campos que usamos). */
export interface YgoCard {
  id: number;
  name: string;
  type: string;
  humanReadableCardType?: string;
  frameType: string;
  desc: string;
  race?: string;
  attribute?: string;
  level?: number;
  linkval?: number;
  linkmarkers?: string[];
  scale?: number;
  atk?: number;
  def?: number;
  archetype?: string;
  ygoprodeck_url?: string;
  banlist_info?: { ban_tcg?: string };
  card_images?: { id: number }[];
  misc_info?: { formats?: string[]; tcg_date?: string }[];
}

type Localized = Partial<Record<string, string | null>>;

/** Carta de YAML Yugi (cards.json): solo lo que hace falta para el español. */
export interface YamlYugiCard {
  password?: number | null;
  name: Localized;
  text?: Localized;
  pendulum_effect?: Localized;
}

export interface CardRow {
  id: number;
  name: string;
  name_es: string | null;
  search_text: string;
  kind: "monster" | "spell" | "trap";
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
  ban_tcg: "Forbidden" | "Limited" | "Semi-Limited" | null;
  tcg_date: string | null;
  image_ids: number[];
  ygoprodeck_url: string | null;
}

const EXTRA_FRAMES = /^(fusion|synchro|xyz|link)(_pendulum)?$/;
const BAN = new Set(["Forbidden", "Limited", "Semi-Limited"]);

/** Minúsculas, sin acentos y sin signos: «Blue-Eyes» → «blue eyes». */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Texto en el que busca Postgres: «|nombre inglés|nombre español|», para poder distinguir exacto y prefijo. */
export function searchText(name: string, nameEs: string | null): string {
  const parts = [normalizeSearch(name)];
  if (nameEs) {
    const es = normalizeSearch(nameEs);
    if (es && es !== parts[0]) parts.push(es);
  }
  return `|${parts.join("|")}|`;
}

/** Solo cartas jugables en TCG: sin Skills de Speed Duel, fichas, comodines ni cartas OCG sin salir. */
export function isTcgPlayable(c: YgoCard): boolean {
  if (c.frameType === "skill" || c.frameType === "token") return false;
  if (/^\?+$/.test(c.name.trim())) return false; // «???»: comodín de YGOPRODeck para cartas sin revelar
  return Boolean(c.misc_info?.[0]?.formats?.includes("TCG"));
}

/** Índice de YAML Yugi por passcode y por nombre inglés (las ilustraciones alternativas cambian el passcode). */
export function indexSpanish(cards: YamlYugiCard[]) {
  const byId = new Map<number, YamlYugiCard>();
  const byName = new Map<string, YamlYugiCard>();
  for (const c of cards) {
    if (!c.name?.es) continue;
    if (c.password) byId.set(c.password, c);
    if (c.name.en) byName.set(c.name.en.toLowerCase(), c);
  }
  return { byId, byName };
}

export type SpanishIndex = ReturnType<typeof indexSpanish>;

function findSpanish(c: YgoCard, index: SpanishIndex): YamlYugiCard | undefined {
  for (const id of [c.id, ...(c.card_images ?? []).map((i) => i.id)]) {
    const hit = index.byId.get(id);
    if (hit) return hit;
  }
  return index.byName.get(c.name.toLowerCase());
}

/** Texto en español con el mismo formato que usa YGOPRODeck para los Péndulo. */
function spanishText(c: YgoCard, es: YamlYugiCard): string | null {
  const text = es.text?.es?.trim() || null;
  const pendulum = es.pendulum_effect?.es?.trim() || null;
  if (!pendulum) return text;
  const isNormal = c.frameType === "normal_pendulum";
  return `[ Efecto de Péndulo ]\n${pendulum}\n[ ${isNormal ? "Texto" : "Efecto de monstruo"} ]\n${text ?? ""}`.trim();
}

export function toCardRow(c: YgoCard, index: SpanishIndex): CardRow {
  const es = findSpanish(c, index);
  const nameEs = es?.name.es?.trim() || null;
  const kind = c.frameType === "spell" ? "spell" : c.frameType === "trap" ? "trap" : "monster";
  const ban = c.banlist_info?.ban_tcg;
  const images = (c.card_images ?? []).map((i) => i.id);
  return {
    id: c.id,
    name: c.name,
    name_es: nameEs,
    search_text: searchText(c.name, nameEs),
    kind,
    frame_type: c.frameType,
    type_line: c.humanReadableCardType ?? c.type,
    is_extra: EXTRA_FRAMES.test(c.frameType),
    race: c.race || null,
    attribute: c.attribute ?? null,
    level: c.level ?? null,
    link_rating: c.linkval ?? null,
    link_markers: c.linkmarkers ?? null,
    scale: c.scale ?? null,
    atk: c.atk ?? null,
    def: c.def ?? null,
    archetype: c.archetype ?? null,
    description: c.desc ?? "",
    description_es: es ? spanishText(c, es) : null,
    ban_tcg: ban && BAN.has(ban) ? (ban as CardRow["ban_tcg"]) : null,
    tcg_date: c.misc_info?.[0]?.tcg_date ?? null,
    image_ids: images.length ? images : [c.id],
    ygoprodeck_url: c.ygoprodeck_url ?? null,
  };
}

/** Copias permitidas por la banlist TCG. */
export function maxCopies(ban: CardRow["ban_tcg"]): number {
  return ban === "Forbidden" ? 0 : ban === "Limited" ? 1 : ban === "Semi-Limited" ? 2 : 3;
}
