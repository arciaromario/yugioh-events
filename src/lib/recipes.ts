import type { SupabaseClient } from "@supabase/supabase-js";
import type { DeckCard, DeckEntry, Legality } from "@/lib/decks";
import { MAX_TAGS, isRecipeTag, type RecipeOrder, type RecipeTag } from "@/lib/domain/recipes";

/** Una fila de la vista recipe_summaries (RF-86, RF-87). */
export interface RecipeSummary {
  id: string;
  author_id: string;
  author_alias: string;
  author_avatar: string | null;
  deck_id: string | null;
  title: string;
  archetype: string | null;
  tags: RecipeTag[];
  cover_card_id: number | null;
  cover_image_id: number | null;
  version: number;
  published_at: string;
  updated_at: string;
  unpublished_at: string | null;
  copies: number;
  legality: Legality;
  legal: boolean;
  likes: number;
  liked: boolean;
  favorite: boolean;
}

export interface RecipeVersion { version: number; created_at: string }

export interface Recipe extends RecipeSummary {
  guide: string | null;
  versions: RecipeVersion[];
}

/** Filtros del explorador (RF-87), leídos de la URL. */
export interface RecipeFilters {
  arquetipo?: string;
  autor?: string;
  etiqueta?: RecipeTag;
  carta?: number;
  legal?: boolean;
  favoritas?: boolean;
  orden: RecipeOrder;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

export function parseRecipeFilters(sp: Record<string, string | string[] | undefined>): RecipeFilters {
  const orden = one(sp.orden);
  const etiqueta = one(sp.etiqueta);
  const carta = one(sp.carta);
  return {
    arquetipo: one(sp.arquetipo)?.slice(0, 60),
    autor: one(sp.autor)?.slice(0, 40),
    etiqueta: etiqueta && isRecipeTag(etiqueta) ? etiqueta : undefined,
    carta: carta && /^\d{1,10}$/.test(carta) ? Number(carta) : undefined,
    legal: one(sp.legal) === "1" || undefined,
    favoritas: one(sp.favoritas) === "1" || undefined,
    orden: orden === "copias" || orden === "votos" ? orden : "nuevas",
  };
}

/** Escapa los comodines de ILIKE para buscar el texto tal cual. */
const likeText = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Recetas publicadas que cumplen los filtros (como mucho 60). */
export async function loadRecipes(supabase: SupabaseClient, f: RecipeFilters): Promise<RecipeSummary[]> {
  let q = supabase.from("recipe_summaries").select("*").is("unpublished_at", null);
  if (f.arquetipo) q = q.ilike("archetype", likeText(f.arquetipo));
  if (f.autor) q = q.ilike("author_alias", likeText(f.autor));
  if (f.etiqueta) q = q.contains("tags", [f.etiqueta]);
  if (f.legal) q = q.eq("legal", true);
  if (f.favoritas) q = q.eq("favorite", true);
  if (f.carta) {
    const { data: ids } = await supabase.rpc("recipes_with_card", { p_card: f.carta });
    const list = (ids ?? []) as string[];
    if (!list.length) return [];
    q = q.in("id", list);
  }
  if (f.orden === "copias") q = q.order("copies", { ascending: false });
  if (f.orden === "votos") q = q.order("likes", { ascending: false });
  // «Más nuevas» = última versión publicada (updated_at); también desempata los otros órdenes.
  q = q.order("updated_at", { ascending: false });
  const { data } = await q.limit(60);
  return (data ?? []) as RecipeSummary[];
}

/** Recetas de un autor (las despublicadas solo las ve él). */
export async function loadAuthorRecipes(supabase: SupabaseClient, authorId: string): Promise<RecipeSummary[]> {
  const { data } = await supabase.from("recipe_summaries").select("*").eq("author_id", authorId).order("updated_at", { ascending: false });
  return (data ?? []) as RecipeSummary[];
}

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function loadRecipe(supabase: SupabaseClient, id: string): Promise<Recipe | null> {
  if (!isUuid(id)) return null;
  const [{ data: summary }, { data: row }, { data: versions }] = await Promise.all([
    supabase.from("recipe_summaries").select("*").eq("id", id).maybeSingle(),
    supabase.from("recipes").select("guide").eq("id", id).maybeSingle(),
    supabase.from("recipe_versions").select("version, created_at").eq("recipe_id", id).order("version", { ascending: false }),
  ]);
  if (!summary) return null;
  return { ...(summary as RecipeSummary), guide: row?.guide ?? null, versions: (versions ?? []) as RecipeVersion[] };
}

/** La receta publicada desde un deck, si la hay (para el cuadro del deck). */
export async function loadDeckRecipe(supabase: SupabaseClient, deckId: string) {
  const { data } = await supabase.from("recipes")
    .select("id, title, guide, archetype, tags, version, unpublished_at").eq("deck_id", deckId).maybeSingle();
  return data as { id: string; title: string; guide: string | null; archetype: string | null; tags: RecipeTag[]; version: number; unpublished_at: string | null } | null;
}

const CARD_FIELDS = "id, name, name_es, kind, frame_type, race, level, link_rating, atk, def, ban_tcg, image_ids, is_extra";

/** Cartas de dos versiones a la vez: la pedida y la anterior (para ver qué cambió). */
export async function loadRecipeCards(supabase: SupabaseClient, recipeId: string, versions: number[]) {
  const { data } = await supabase.from("recipe_cards")
    .select(`version, card_id, zone, quantity, card:cards(${CARD_FIELDS})`)
    .eq("recipe_id", recipeId).in("version", versions);
  const rows = (data ?? []) as unknown as (DeckEntry & { version: number })[];
  const by = new Map<number, DeckEntry[]>(versions.map((v) => [v, []]));
  for (const { version, ...e } of rows) by.get(version)?.push(e);
  return by;
}

/** Nombre e imagen de cartas sueltas (las que salen en el historial y ya no están). */
export async function loadCardsById(supabase: SupabaseClient, ids: number[]): Promise<Map<number, DeckCard>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.from("cards").select(CARD_FIELDS).in("id", ids);
  return new Map(((data ?? []) as DeckCard[]).map((c) => [c.id, c]));
}

/** Etiquetas elegidas en un formulario, sin repetir y como mucho MAX_TAGS. */
export function formTags(form: FormData): RecipeTag[] | { error: string } {
  const tags = [...new Set(form.getAll("tags").map(String))];
  if (tags.some((t) => !isRecipeTag(t))) return { error: "Alguna etiqueta no es válida." };
  if (tags.length > MAX_TAGS) return { error: `Elige como mucho ${MAX_TAGS} etiquetas.` };
  return tags as RecipeTag[];
}
