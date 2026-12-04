import type { SupabaseClient } from "@supabase/supabase-js";
import type { Card } from "@/lib/cards";
import type { Zone } from "@/lib/domain/decks";

/** Lo que devuelve deck_legality (RF-53). */
export interface Legality { legal: boolean; reasons: string[]; main: number; extra: number; side: number }

export interface DeckSummary {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  cover_card_id: number | null;
  cover_image_id: number | null;
  updated_at: string;
  legality: Legality;
}

export type DeckCard = Pick<Card, "id" | "name" | "name_es" | "kind" | "frame_type" | "race" | "level" | "link_rating" | "atk" | "def" | "ban_tcg" | "image_ids" | "is_extra">;
export interface DeckEntry { card_id: number; zone: Zone; quantity: number; card: DeckCard }

export interface Deck extends DeckSummary {
  owner: { alias: string };
  entries: DeckEntry[];
}

/**
 * Decks que permite tu plan (RF-154): Postgres decide con max_decks(); null = sin límite.
 * Sin sesión o si falla, se queda en el mínimo del plan gratuito.
 */
export async function loadDeckLimit(supabase: SupabaseClient): Promise<number | null> {
  const { data } = await supabase.rpc("max_decks");
  const n = typeof data === "number" ? data : 3;
  return n >= 2147483647 ? null : n;
}

const CARD_FIELDS = "id, name, name_es, kind, frame_type, race, level, link_rating, atk, def, ban_tcg, image_ids, is_extra";

export async function loadDeckSummaries(supabase: SupabaseClient, ownerId: string): Promise<DeckSummary[]> {
  const { data } = await supabase.from("deck_summaries").select("*").eq("owner_id", ownerId).order("updated_at", { ascending: false });
  return (data ?? []) as DeckSummary[];
}

export async function loadDeck(supabase: SupabaseClient, id: string): Promise<Deck | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [{ data: summary }, { data: entries }] = await Promise.all([
    supabase.from("deck_summaries").select("*").eq("id", id).maybeSingle(),
    supabase.from("deck_cards").select(`card_id, zone, quantity, card:cards(${CARD_FIELDS})`).eq("deck_id", id),
  ]);
  if (!summary) return null;
  const { data: owner } = await supabase.from("profiles").select("alias").eq("id", summary.owner_id).single();
  return {
    ...(summary as DeckSummary),
    owner: { alias: owner?.alias ?? "?" },
    entries: (entries ?? []) as unknown as DeckEntry[],
  };
}

/** Texto corto con los tamaños: «Main 40 · Extra 15 · Side 15». */
export const sizesLabel = (l: Legality) => `Main ${l.main} · Extra ${l.extra} · Side ${l.side}`;

/** Arquetipos del catálogo, para el filtro del buscador dentro de los decks. */
export async function loadArchetypes(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.rpc("card_facets");
  return ((data ?? { archetypes: [] }) as { archetypes: string[] }).archetypes;
}

/** La carta de portada con lo que necesita el selector (RF-57). */
export async function loadCoverCard(supabase: SupabaseClient, cardId: number | null) {
  if (!cardId) return null;
  const { data } = await supabase.from("cards").select("id, name, name_es, image_ids").eq("id", cardId).maybeSingle();
  return data ? { id: data.id as number, name: data.name as string, name_es: data.name_es as string | null, image_id: (data.image_ids as number[])[0] ?? data.id } : null;
}
