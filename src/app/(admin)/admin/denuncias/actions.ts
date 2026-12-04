"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

/** Resolver una denuncia (RF-137): ocultar el contenido o descartarla. Queda en la bitácora. */
export async function moderate(reportId: number, action: "hide" | "dismiss"): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_moderate", { p_report: reportId, p_action: action });
  if (error) return { error: error.message || "No se pudo resolver la denuncia." };
  revalidatePath("/admin/denuncias");
  return { ok: action === "hide" ? "Contenido retirado." : "Denuncia descartada." };
}

export async function unhidePost(postId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_unhide_post", { p_post: postId });
  if (error) return { error: error.message || "No se pudo volver a mostrar." };
  revalidatePath("/admin/denuncias");
  return { ok: "La publicación se vuelve a ver." };
}
