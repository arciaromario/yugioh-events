"use server";

import type { ActionState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { PUSH_CATEGORIES, type PushCategory } from "@/lib/notifications";

/** Silencia o reactiva el push de una categoría de avisos (la campana los muestra igual). */
export async function setPushMuted(category: PushCategory, muted: boolean): Promise<ActionState & { muted?: string[] }> {
  if (!PUSH_CATEGORIES.some((c) => c.key === category)) return { error: "Tipo de aviso desconocido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_push_muted", { p_category: category, p_muted: muted });
  if (error) return { error: error.message };
  return { muted: (data as string[] | null) ?? [] };
}
