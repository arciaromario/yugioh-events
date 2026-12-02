"use server";

import { CARD_PAGE_SIZE, type BanStatus, type Card, type CardKind, type CardSort } from "@/lib/cards";
import { createClient } from "@/lib/supabase/server";

export interface CardFilters {
  query?: string;
  kind?: CardKind;
  frame?: string;
  extra?: boolean;
  attribute?: string;
  race?: string;
  archetype?: string;
  level_min?: number;
  level_max?: number;
  link_min?: number;
  link_max?: number;
  atk_min?: number;
  atk_max?: number;
  def_min?: number;
  def_max?: number;
  ban?: BanStatus | "Unlimited";
  sort?: CardSort;
}

export interface CardPage { cards: Card[]; total: number; error?: string }

/** Buscador de cartas (RF-47, RF-48): todo en Postgres, sin llamar a la API. */
export async function searchCards(filters: CardFilters, offset = 0): Promise<CardPage> {
  const supabase = await createClient();
  const f = filters;
  const { data, error } = await supabase.rpc("search_cards", {
    p_query: f.query?.trim().slice(0, 80) || null,
    p_kind: f.kind ?? null,
    p_frame: f.kind === "monster" ? f.frame ?? null : null,
    p_extra: f.kind === "monster" ? f.extra ?? null : null,
    p_attribute: f.kind === "monster" ? f.attribute ?? null : null,
    p_race: f.race ?? null,
    p_archetype: f.archetype ?? null,
    p_level_min: f.level_min ?? null,
    p_level_max: f.level_max ?? null,
    p_link_min: f.link_min ?? null,
    p_link_max: f.link_max ?? null,
    p_atk_min: f.atk_min ?? null,
    p_atk_max: f.atk_max ?? null,
    p_def_min: f.def_min ?? null,
    p_def_max: f.def_max ?? null,
    p_ban: f.ban ?? null,
    p_sort: f.sort ?? (f.query?.trim() ? "relevance" : "name"),
    p_limit: CARD_PAGE_SIZE,
    p_offset: offset,
  });
  if (error) {
    console.error("search_cards:", error);
    return { cards: [], total: 0, error: "No se pudo buscar. Revisa la conexión e inténtalo de nuevo." };
  }
  return data as CardPage;
}
