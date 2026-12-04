"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

/** Pasa la propiedad de un torneo a otro organizador (RF-62, RF-74). Solo admins. */
export async function transferTournament(id: string, userId: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("transfer_tournament", { p_tournament: id, p_user: userId });
  if (error) return { error: error.message || "No se pudo pasar la propiedad." };
  revalidatePath("/admin/torneos");
  revalidatePath(`/admin/torneos/${id}`);
  revalidatePath(`/torneos/${id}`);
  return { ok: "Propiedad traspasada." };
}

/** Cancela cualquier torneo que no haya empezado (RF-74). */
export async function cancelAnyTournament(id: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("cancel_tournament", { p_tournament: id });
  if (error) return { error: error.message || "No se pudo cancelar." };
  revalidatePath("/admin/torneos");
  revalidatePath("/torneos");
  return { ok: "Torneo cancelado. Se avisó a los inscritos." };
}
