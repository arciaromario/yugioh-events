"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import type { CollectionKind } from "@/lib/collection";
import { createClient } from "@/lib/supabase/server";

/** Pone las copias de una carta en Tengo o Busco (0 la quita) (RF-99). */
export async function setCollection(cardId: number, kind: CollectionKind, quantity: number): Promise<ActionState & { quantity?: number }> {
  if (!Number.isInteger(cardId) || (kind !== "have" && kind !== "want")) return { error: "Esa carta no existe." };
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) return { error: "Pon entre 0 y 99 copias." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_collection", { p_card: cardId, p_kind: kind, p_quantity: quantity });
  if (error) return { error: error.message };
  revalidatePath("/cartas/carpeta");
  return { quantity: data as number };
}

/** Añade a Busco lo que te falta de una receta (RF-100). */
export async function wantRecipeMissing(recipeId: string): Promise<ActionState> {
  if (!/^[0-9a-f-]{36}$/i.test(recipeId)) return { error: "Esa receta no existe." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("want_recipe_missing", { p_recipe: recipeId });
  if (error) return { error: error.message };
  revalidatePath(`/recetas/${recipeId}`);
  revalidatePath("/cartas/carpeta");
  const n = (data as number) ?? 0;
  return { ok: n ? `${n} ${n === 1 ? "carta añadida" : "cartas añadidas"} a Busco.` : "Ya buscabas todo lo que te falta." };
}
