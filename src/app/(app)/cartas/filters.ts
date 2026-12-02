import type { BanStatus, CardKind, CardSort } from "@/lib/cards";
import type { CardFilters } from "./actions";

/**
 * Los filtros del buscador viven en la URL (?q=…&kind=monster&atk=2000-3000), así
 * se puede volver atrás desde una ficha o compartir una búsqueda.
 */
type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
const int = (v: string | undefined) => (v && /^-?\d{1,5}$/.test(v) ? Number(v) : undefined);
const range = (v: string | undefined) => {
  const [a, b] = (v ?? "").split("-");
  return [int(a), int(b)] as const;
};
const pick = <T extends string>(v: string | undefined, allowed: readonly T[]) =>
  allowed.includes(v as T) ? (v as T) : undefined;

export function parseFilters(p: Params): CardFilters {
  const [level_min, level_max] = range(one(p.nivel));
  const [link_min, link_max] = range(one(p.link));
  const [atk_min, atk_max] = range(one(p.atk));
  const [def_min, def_max] = range(one(p.def));
  const deck = one(p.deck);
  return {
    query: one(p.q)?.slice(0, 80),
    kind: pick<CardKind>(one(p.tipo), ["monster", "spell", "trap"]),
    frame: one(p.marco),
    extra: deck === "extra" ? true : deck === "main" ? false : undefined,
    attribute: one(p.atributo),
    race: one(p.raza),
    archetype: one(p.arquetipo),
    level_min, level_max, link_min, link_max, atk_min, atk_max, def_min, def_max,
    ban: pick<BanStatus | "Unlimited">(one(p.banlist), ["Forbidden", "Limited", "Semi-Limited", "Unlimited"]),
    sort: pick<CardSort>(one(p.orden), ["relevance", "name", "atk", "def", "level", "new"]),
  };
}

export function filtersToSearch(f: CardFilters): string {
  const s = new URLSearchParams();
  const set = (k: string, v: string | number | undefined) => { if (v !== undefined && v !== "") s.set(k, String(v)); };
  const pair = (k: string, a?: number, b?: number) => { if (a != null || b != null) s.set(k, `${a ?? ""}-${b ?? ""}`); };
  set("q", f.query?.trim());
  set("tipo", f.kind);
  set("marco", f.frame);
  set("deck", f.extra === true ? "extra" : f.extra === false ? "main" : undefined);
  set("atributo", f.attribute);
  set("raza", f.race);
  set("arquetipo", f.archetype);
  pair("nivel", f.level_min, f.level_max);
  pair("link", f.link_min, f.link_max);
  pair("atk", f.atk_min, f.atk_max);
  pair("def", f.def_min, f.def_max);
  set("banlist", f.ban);
  set("orden", f.sort);
  const qs = s.toString();
  return qs ? `?${qs}` : "";
}

/** Cuántos filtros del panel están activos (sin contar texto, tipo de carta ni orden). */
export function countPanelFilters(f: CardFilters): number {
  const keys: (keyof CardFilters)[] = ["frame", "extra", "attribute", "race", "archetype", "ban"];
  const pairs: [keyof CardFilters, keyof CardFilters][] = [["level_min", "level_max"], ["link_min", "link_max"], ["atk_min", "atk_max"], ["def_min", "def_max"]];
  return keys.filter((k) => f[k] !== undefined).length + pairs.filter(([a, b]) => f[a] !== undefined || f[b] !== undefined).length;
}

/** Cambia el tipo de carta y quita los filtros que solo valían para el anterior. */
export function withKind(f: CardFilters, kind: CardKind | undefined): CardFilters {
  return {
    query: f.query, archetype: f.archetype, ban: f.ban, sort: f.sort, kind,
    ...(kind === "monster" ? { frame: f.frame, extra: f.extra, attribute: f.attribute, race: f.race,
      level_min: f.level_min, level_max: f.level_max, link_min: f.link_min, link_max: f.link_max,
      atk_min: f.atk_min, atk_max: f.atk_max, def_min: f.def_min, def_max: f.def_max } : {}),
  };
}

/** Quita los filtros del panel y deja el texto, el tipo y el orden. */
export const clearPanelFilters = (f: CardFilters): CardFilters => ({ query: f.query, kind: f.kind, sort: f.sort });
