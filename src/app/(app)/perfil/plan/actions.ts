"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

/** Pedir un plan o renovarlo (RF-161). Postgres avisa a los admins. */
export async function requestPlan(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("request_plan", {
    p_plan: String(form.get("plan") ?? ""), p_months: Number(form.get("months")), p_note: String(form.get("note") ?? ""),
  });
  if (error) return { error: error.message || "No se pudo enviar la solicitud." };
  revalidatePath("/perfil/plan");
  return { ok: "Solicitud enviada. Te avisaremos cuando el administrador la revise." };
}

export async function cancelPlanRequest(id: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("cancel_plan_request", { p_id: id });
  if (error) return { error: error.message || "No se pudo retirar la solicitud." };
  revalidatePath("/perfil/plan");
  return { ok: "Solicitud retirada." };
}
