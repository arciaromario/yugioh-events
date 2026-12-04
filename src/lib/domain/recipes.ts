/**
 * Recetas de decks (RF-86 a RF-92 de docs/extension-jugador.html): etiquetas, cambios
 * entre versiones, estadísticas y el formato básico de la guía. Lógica pura; las reglas
 * que protegen los datos (quién publica, versiones, copias) viven en Postgres.
 */
import type { Kind, Zone } from "./decks";

/** Etiquetas permitidas (las mismas que acepta el check de la tabla recipes). */
export const RECIPE_TAGS = ["económico", "competitivo", "casual", "principiantes", "divertido", "anti-meta"] as const;
export type RecipeTag = (typeof RECIPE_TAGS)[number];
export const MAX_TAGS = 4;
export const isRecipeTag = (t: string): t is RecipeTag => (RECIPE_TAGS as readonly string[]).includes(t);

export type RecipeOrder = "copias" | "votos" | "nuevas";
export const RECIPE_ORDERS: { key: RecipeOrder; label: string }[] = [
  { key: "nuevas", label: "Más nuevas" },
  { key: "copias", label: "Más copiadas" },
  { key: "votos", label: "Más votadas" },
];

export interface CardLine { card_id: number; zone: Zone; quantity: number }

/** Una carta que entra o sale entre dos versiones: `delta` > 0 entra, < 0 sale. */
export interface VersionChange { card_id: number; zone: Zone; delta: number }

/** Qué cartas entraron y salieron de una versión a la siguiente (RF-86). */
export function diffVersions(prev: CardLine[], next: CardLine[]): VersionChange[] {
  const key = (l: CardLine) => `${l.zone}:${l.card_id}`;
  const before = new Map(prev.map((l) => [key(l), l.quantity]));
  const after = new Map(next.map((l) => [key(l), l.quantity]));
  const changes: VersionChange[] = [];
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    const delta = (after.get(k) ?? 0) - (before.get(k) ?? 0);
    if (delta === 0) continue;
    const [zone, id] = k.split(":");
    changes.push({ card_id: Number(id), zone: zone as Zone, delta });
  }
  const zoneOrder: Record<Zone, number> = { main: 0, extra: 1, side: 2 };
  return changes.sort((a, b) => zoneOrder[a.zone] - zoneOrder[b.zone] || b.delta - a.delta || a.card_id - b.card_id);
}

/** «+3 −2»: copias que entran y salen en total. */
export function changeCounts(changes: VersionChange[]) {
  return {
    added: changes.reduce((n, c) => n + Math.max(0, c.delta), 0),
    removed: changes.reduce((n, c) => n + Math.max(0, -c.delta), 0),
  };
}

/* ───────────────────────── Estadísticas (RF-92) ───────────────────────── */

export interface StatCard { quantity: number; card: { kind: Kind; level: number | null; link_rating: number | null } }

/** Monstruos, mágicas y trampas del Main. */
export function kindSplit(main: StatCard[]): Record<Kind, number> {
  const out: Record<Kind, number> = { monster: 0, spell: 0, trap: 0 };
  for (const e of main) out[e.card.kind] += e.quantity;
  return out;
}

/** Copias de monstruos del Main por nivel (sin los Link, que no tienen nivel). */
export function levelCurve(main: StatCard[]): { level: number; count: number }[] {
  const by = new Map<number, number>();
  for (const e of main) {
    if (e.card.kind !== "monster" || e.card.level == null || e.card.link_rating != null) continue;
    by.set(e.card.level, (by.get(e.card.level) ?? 0) + e.quantity);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([level, count]) => ({ level, count }));
}

/** Combinaciones C(n, k) en coma flotante (n pequeño: hasta 60 cartas). */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

export const OPENING_HAND = 5;

/**
 * Probabilidad de tener al menos una de `copies` copias en la mano inicial de `hand`
 * cartas de un Main de `deckSize` (hipergeométrica): 1 − C(N−k, 5) / C(N, 5).
 */
export function openingOdds(deckSize: number, copies: number, hand = OPENING_HAND): number {
  if (deckSize <= 0 || copies <= 0) return 0;
  if (copies >= deckSize || hand >= deckSize) return 1;
  return 1 - choose(deckSize - copies, hand) / choose(deckSize, hand);
}

/** «33,8 %». */
export const formatPercent = (p: number) =>
  `${(Math.round(p * 1000) / 10).toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

/* ───────────────────────── Guía con formato básico (RF-86) ───────────────────────── */

/** Trozo de texto en línea: normal, **negrita** o *cursiva*. */
export type Inline = { t: "text" | "bold" | "italic"; v: string };
export type GuideBlock =
  | { type: "heading"; text: Inline[] }
  | { type: "paragraph"; text: Inline[] }
  | { type: "list"; items: Inline[][] };

/** Lee **negrita** y *cursiva*. Lo que no cierra se queda como texto. */
export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) out.push({ t: "text", v: s.slice(last, m.index) });
    out.push(m[1] !== undefined ? { t: "bold", v: m[1] } : { t: "italic", v: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}

/**
 * Guía de la receta en bloques: «## » es un título, las líneas que empiezan por «- » forman
 * una lista y una línea en blanco separa párrafos. Nunca se interpreta HTML.
 */
export function parseGuide(text: string): GuideBlock[] {
  const blocks: GuideBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "paragraph", text: parseInline(para.join(" ")) });
    if (list.length) blocks.push({ type: "list", items: list.map(parseInline) });
    para = [];
    list = [];
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith("## ")) { flush(); blocks.push({ type: "heading", text: parseInline(line.slice(3).trim()) }); continue; }
    if (/^[-•]\s+/.test(line)) {
      if (para.length) { blocks.push({ type: "paragraph", text: parseInline(para.join(" ")) }); para = []; }
      list.push(line.replace(/^[-•]\s+/, ""));
      continue;
    }
    if (list.length) { blocks.push({ type: "list", items: list.map(parseInline) }); list = []; }
    para.push(line);
  }
  flush();
  return blocks;
}
