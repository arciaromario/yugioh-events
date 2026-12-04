import type { SupabaseClient } from "@supabase/supabase-js";
import type { Card } from "@/lib/cards";

/** Colección (RF-99, RF-100): la carpeta de cartas que tengo y que busco. */
export type CollectionKind = "have" | "want";

export const KIND_LABEL: Record<CollectionKind, string> = { have: "Tengo", want: "Busco" };

/** Copias de una carta en mi carpeta. */
export interface Holding { have: number; want: number }

/** Mi carpeta entera, carta a carta (para marcar las cartas del buscador). */
export async function loadMyHoldings(supabase: SupabaseClient, userId: string | undefined): Promise<Record<number, Holding>> {
  if (!userId) return {};
  const { data } = await supabase.from("collection").select("card_id, kind, quantity").eq("user_id", userId);
  const out: Record<number, Holding> = {};
  for (const r of (data ?? []) as { card_id: number; kind: CollectionKind; quantity: number }[]) {
    out[r.card_id] ??= { have: 0, want: 0 };
    out[r.card_id][r.kind] = r.quantity;
  }
  return out;
}

const CARD_FIELDS = "id, name, name_es, kind, frame_type, race, level, link_rating, atk, def, ban_tcg, image_ids, is_extra";
export type CollectionCard = Pick<Card, "id" | "name" | "name_es" | "kind" | "frame_type" | "race" | "level" | "link_rating" | "atk" | "def" | "ban_tcg" | "image_ids" | "is_extra">;

export interface CollectionEntry { card: CollectionCard; quantity: number; updated_at: string }

/** Las cartas de una lista de mi carpeta, de la última que cambié a la primera. */
export async function loadCollection(supabase: SupabaseClient, userId: string, kind: CollectionKind): Promise<CollectionEntry[]> {
  const { data } = await supabase.from("collection")
    .select(`quantity, updated_at, card:cards(${CARD_FIELDS})`)
    .eq("user_id", userId).eq("kind", kind)
    .order("updated_at", { ascending: false });
  return (data ?? []) as unknown as CollectionEntry[];
}

/** Una coincidencia con otro jugador (collection_matches()). */
export interface CollectionMatch {
  direction: "they_have" | "they_want";
  player_id: string;
  alias: string;
  avatar_url: string | null;
  card_id: number;
  my_quantity: number;
  their_quantity: number;
}

/** Coincidencias agrupadas por jugador, con las cartas de cada sentido. */
export interface PlayerMatches {
  player: { id: string; alias: string; avatar_url: string | null };
  theyHave: (CollectionMatch & { card: CollectionCard })[];
  theyWant: (CollectionMatch & { card: CollectionCard })[];
}

export async function loadMatches(supabase: SupabaseClient): Promise<PlayerMatches[]> {
  const { data } = await supabase.rpc("collection_matches");
  const rows = (data ?? []) as CollectionMatch[];
  if (!rows.length) return [];
  const cards = await loadCardsById(supabase, [...new Set(rows.map((r) => r.card_id))]);
  const by = new Map<string, PlayerMatches>();
  for (const r of rows) {
    const card = cards.get(r.card_id);
    if (!card) continue;
    const e = by.get(r.player_id) ?? { player: { id: r.player_id, alias: r.alias, avatar_url: r.avatar_url }, theyHave: [], theyWant: [] };
    (r.direction === "they_have" ? e.theyHave : e.theyWant).push({ ...r, card });
    by.set(r.player_id, e);
  }
  // Primero con quien más se puede cambiar.
  return [...by.values()].sort((a, b) =>
    Math.min(b.theyHave.length, b.theyWant.length) - Math.min(a.theyHave.length, a.theyWant.length)
    || (b.theyHave.length + b.theyWant.length) - (a.theyHave.length + a.theyWant.length)
    || a.player.alias.localeCompare(b.player.alias, "es"));
}

/** Quién tiene y quién busca una carta (card_holders()). */
export interface CardHolder { player_id: string; alias: string; avatar_url: string | null; kind: CollectionKind; quantity: number }

export async function loadHolders(supabase: SupabaseClient, cardId: number): Promise<CardHolder[]> {
  const { data } = await supabase.rpc("card_holders", { p_card: cardId });
  return (data ?? []) as CardHolder[];
}

/** Lo que me falta de una receta (recipe_missing()). */
export interface MissingCard { card_id: number; needed: number; have: number; missing: number; holders: number }

export async function loadRecipeMissing(supabase: SupabaseClient, recipeId: string): Promise<MissingCard[]> {
  const { data } = await supabase.rpc("recipe_missing", { p_recipe: recipeId });
  return (data ?? []) as MissingCard[];
}

/** Carpeta de un jugador vista desde su perfil (player_collection_summary()). */
export interface CollectionSummary { have: number; want: number; they_have: number; they_want: number }

export async function loadCollectionSummary(supabase: SupabaseClient, playerId: string): Promise<CollectionSummary> {
  const { data } = await supabase.rpc("player_collection_summary", { p_player: playerId });
  return (data ?? { have: 0, want: 0, they_have: 0, they_want: 0 }) as CollectionSummary;
}

export async function loadCardsById(supabase: SupabaseClient, ids: number[]): Promise<Map<number, CollectionCard>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.from("cards").select(CARD_FIELDS).in("id", ids);
  return new Map(((data ?? []) as CollectionCard[]).map((c) => [c.id, c]));
}
