"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

/** Recalcula todo el Elo reproduciendo las partidas confirmadas (RF-77). Queda en la bitácora. */
export async function recalcElo(): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("admin_recalc_elo");
  if (error) return { error: error.message || "No se pudo recalcular el Elo." };
  revalidatePath("/", "layout");
  return { ok: "Elo recalculado para todos los jugadores." };
}
