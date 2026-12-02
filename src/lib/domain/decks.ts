/**
 * Decks (RF-51 a RF-57): formato .ydk y agrupación para mostrarlos. Lógica pura;
 * las reglas que protegen los datos (3 decks, 3 copias, zonas) viven en Postgres.
 */

export type Zone = "main" | "extra" | "side";
export const ZONES: Zone[] = ["main", "extra", "side"];

export interface YdkDeck { main: number[]; extra: number[]; side: number[] }

/**
 * Lee un .ydk (el formato de YGOPRODeck, EDOPro y Master Duel): secciones #main, #extra
 * y !side con un passcode por línea; las copias se repiten. Ignora comentarios y basura.
 */
export function parseYdk(text: string): YdkDeck {
  const deck: YdkDeck = { main: [], extra: [], side: [] };
  let zone: Zone | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().toLowerCase();
    if (line === "#main") zone = "main";
    else if (line === "#extra") zone = "extra";
    else if (line === "!side" || line === "#side") zone = "side";
    else if (zone && /^\d{1,10}$/.test(line)) deck[zone].push(Number(line));
  }
  return deck;
}

/** Escribe un .ydk a partir de las cartas del deck. */
export function toYdk(entries: { card_id: number; zone: Zone; quantity: number }[], title = "Yugioh Events"): string {
  const lines = [`#created by ${title}`];
  for (const zone of ZONES) {
    lines.push(zone === "side" ? "!side" : `#${zone}`);
    for (const e of entries.filter((x) => x.zone === zone)) {
      for (let i = 0; i < e.quantity; i++) lines.push(String(e.card_id));
    }
  }
  return lines.join("\n") + "\n";
}

export const ydkSize = (d: YdkDeck) => d.main.length + d.extra.length + d.side.length;

export type Kind = "monster" | "spell" | "trap";
const KIND_ORDER: Kind[] = ["monster", "spell", "trap"];

/** Agrupa las cartas de una zona en monstruos, mágicas y trampas, con el recuento de cada grupo (RF-54). */
export function groupByKind<T extends { quantity: number; card: { kind: Kind; name: string; name_es: string | null } }>(entries: T[]) {
  return KIND_ORDER.map((kind) => {
    const items = entries
      .filter((e) => e.card.kind === kind)
      .sort((a, b) => (a.card.name_es ?? a.card.name).localeCompare(b.card.name_es ?? b.card.name, "es"));
    return { kind, items, count: items.reduce((n, e) => n + e.quantity, 0) };
  }).filter((g) => g.items.length > 0);
}
