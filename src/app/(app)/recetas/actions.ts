"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { formTags } from "@/lib/recipes";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Publica el deck como receta o publica sus cambios (RF-86). Postgres decide si hay una
 * versión nueva: solo cuando cambian las cartas; el título y la guía se actualizan siempre.
 */
export async function publishRecipe(deckId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const title = text(form, "title");
  const guide = text(form, "guide");
  const archetype = text(form, "archetype");
  const tags = formTags(form);
  if ("error" in tags) return { error: tags.error };
  if (title.length < 3 || title.length > 60) return { error: "El título tiene que tener entre 3 y 60 caracteres." };
  if (!archetype) return { error: "Indica el arquetipo o la estrategia del deck." };
  if (archetype.length > 60) return { error: "El arquetipo admite como máximo 60 caracteres." };
  if (guide.length > 4000) return { error: "La guía admite como máximo 4000 caracteres." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_recipe", {
    p_deck: deckId, p_title: title, p_guide: guide || null, p_archetype: archetype, p_tags: tags,
  });
  if (error) return { error: error.message };
  revalidatePath("/recetas");
  revalidatePath(`/decks/${deckId}`);
  redirect(`/recetas/${data}`);
}

/** Despublica o vuelve a publicar una receta (solo su autor). */
export async function setRecipePublished(recipeId: string, published: boolean): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_recipe_published", { p_recipe: recipeId, p_published: published });
  if (error) return { error: error.message };
  revalidatePath("/recetas");
  revalidatePath(`/recetas/${recipeId}`);
  return { ok: published ? "La receta vuelve a estar publicada." : "Receta despublicada. Solo tú la ves." };
}

/**
 * Copia una versión de la receta a un deck nuevo o, si ya tienes 3, sustituyendo el
 * contenido de uno de los tuyos (RF-89). Lleva al deck copiado.
 */
export async function copyRecipe(recipeId: string, version: number, replaceDeck: string | null): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_recipe", {
    p_recipe: recipeId, p_version: version, p_replace_deck: replaceDeck,
  });
  if (error) return { error: error.message };
  revalidatePath("/decks");
  revalidatePath(`/recetas/${recipeId}`);
  redirect(`/decks/${data}`);
}

/** Me gusta (RF-90): uno por jugador; no en las tuyas. */
export async function toggleLike(recipeId: string, on: boolean): Promise<ActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { error } = on
    ? await supabase.from("recipe_likes").upsert({ recipe_id: recipeId, user_id: user.id }, { ignoreDuplicates: true })
    : await supabase.from("recipe_likes").delete().eq("recipe_id", recipeId).eq("user_id", user.id);
  if (error) return { error: on ? "No puedes dar me gusta a esta receta." : error.message };
  revalidatePath(`/recetas/${recipeId}`);
  return {};
}

/** Favoritas (RF-90): privadas, para encontrarlas luego en el explorador. */
export async function toggleFavorite(recipeId: string, on: boolean): Promise<ActionState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { error } = on
    ? await supabase.from("recipe_favorites").upsert({ recipe_id: recipeId, user_id: user.id }, { ignoreDuplicates: true })
    : await supabase.from("recipe_favorites").delete().eq("recipe_id", recipeId).eq("user_id", user.id);
  if (error) return { error: error.message };
  revalidatePath(`/recetas/${recipeId}`);
  return {};
}

/** Comentar una receta para preguntar o sugerir cambios (RF-91). */
export async function addRecipeComment(recipeId: string, body: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_recipe_comment", { p_recipe: recipeId, p_body: body });
  if (error) return { error: error.message || "No se pudo enviar el comentario." };
  revalidatePath(`/recetas/${recipeId}`);
  return {};
}

/** Lo borran su autor, el autor de la receta y el Admin (RF-91). */
export async function deleteRecipeComment(recipeId: string, commentId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_recipe_comment", { p_comment: commentId });
  if (error) return { error: error.message || "No se pudo borrar el comentario." };
  revalidatePath(`/recetas/${recipeId}`);
  return {};
}
