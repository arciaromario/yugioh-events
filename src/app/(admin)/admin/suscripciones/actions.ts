"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

/**
 * Suscripciones desde Administración (RF-145 a RF-148). Las RPC comprueban que quien
 * llama es admin y dejan cada cambio en la bitácora.
 */
async function rpc(fn: string, args: Record<string, unknown>, ok: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: error.message || "No se pudo guardar." };
  revalidatePath("/", "layout");
  return { ok };
}

/** Activar o renovar (RF-145): duración en meses o «hasta» una fecha. */
export async function grantSubscription(userId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const plan = String(form.get("plan") ?? "");
  const duration = String(form.get("duration") ?? "");
  const until = String(form.get("until") ?? "");
  const amountRaw = String(form.get("amount") ?? "").replace(",", ".").trim();
  const amount = amountRaw === "" ? null : Number(amountRaw);
  if (!plan) return { error: "Elige un plan." };
  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return { error: "El importe tiene que ser un número positivo." };
  let months: number | null = null;
  let untilIso: string | null = null;
  if (duration === "fecha") {
    if (!until || Number.isNaN(Date.parse(until))) return { error: "Elige la fecha de fin." };
    untilIso = until;
  } else {
    months = Number(duration);
    if (!Number.isInteger(months) || months < 1) return { error: "Elige la duración." };
  }
  return rpc("admin_grant_subscription", {
    p_user: userId, p_plan: plan, p_months: months, p_until: untilIso, p_amount: amount, p_note: String(form.get("note") ?? ""),
  }, "Plan activado. Le hemos avisado.");
}

export async function cancelSubscription(id: string): Promise<ActionState> {
  return rpc("admin_cancel_subscription", { p_id: id }, "Suscripción cancelada.");
}

/** Editar un plan y sus ventajas (RF-142, RF-143). En los límites, vacío es «sin límite». */
export async function updatePlan(key: string, _: ActionState, form: FormData): Promise<ActionState> {
  const features: Record<string, number | null> = {};
  for (const [name, value] of form.entries()) {
    if (!name.startsWith("f:")) continue;
    const v = String(value).trim();
    if (v === "") { features[name.slice(2)] = null; continue; }
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) return { error: "Los límites tienen que ser números enteros positivos." };
    features[name.slice(2)] = n;
  }
  // Las casillas sin marcar no llegan en el formulario: valen 0.
  for (const name of String(form.get("flags") ?? "").split(",").filter(Boolean)) {
    features[name] = form.get(`flag:${name}`) ? 1 : 0;
  }
  return rpc("admin_update_plan", {
    p_key: key, p_name: String(form.get("name") ?? ""), p_description: String(form.get("description") ?? ""),
    p_price_text: String(form.get("price") ?? ""), p_features: features,
  }, "Plan guardado.");
}

export async function updateSubscriptionSettings(_: ActionState, form: FormData): Promise<ActionState> {
  return rpc("admin_update_subscription_settings", {
    p_grace_days: Number(form.get("grace")), p_instructions: String(form.get("instructions") ?? ""),
  }, "Configuración guardada.");
}

/** Aprobar o rechazar una solicitud de plan (RF-162). Al aprobar se activa como a mano. */
export async function resolvePlanRequest(id: string, approve: boolean, _: ActionState, form: FormData): Promise<ActionState> {
  const amountRaw = String(form.get("amount") ?? "").replace(",", ".").trim();
  const amount = amountRaw === "" ? null : Number(amountRaw);
  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return { error: "El importe tiene que ser un número positivo." };
  return rpc("admin_resolve_plan_request", { p_id: id, p_approve: approve, p_amount: approve ? amount : null, p_note: String(form.get("note") ?? "") },
    approve ? "Aprobada: plan activado y jugador avisado." : "Rechazada. Le hemos avisado.");
}

/** Avisos de pago (RF-155): para cada aviso, el plan mínimo o vacío (lo reciben todos). */
export async function updateNotificationPlans(_: ActionState, form: FormData): Promise<ActionState> {
  const { PAYABLE_NOTIFICATIONS } = await import("@/lib/notifications");
  const rules: Record<string, string | null> = {};
  for (const { items } of PAYABLE_NOTIFICATIONS) {
    for (const { kind } of items) rules[kind] = String(form.get(`n:${kind}`) ?? "") || null;
  }
  return rpc("admin_set_notification_plans", { p_rules: rules }, "Avisos de pago guardados.");
}

/** Promoción de un plan (RF-165). Las fechas llegan ya en ISO desde el navegador. */
export async function setPlanPromo(key: string, _: ActionState, form: FormData): Promise<ActionState> {
  const remove = form.get("remove") === "1";
  const date = (k: string) => {
    const v = String(form.get(k) ?? "");
    return remove || !v ? null : v;
  };
  const starts = date("starts_at");
  const ends = date("ends_at");
  if ((starts && Number.isNaN(Date.parse(starts))) || (ends && Number.isNaN(Date.parse(ends)))) return { error: "Revisa las fechas." };
  return rpc("admin_set_plan_promo", {
    p_key: key,
    p_label: remove ? "" : String(form.get("label") ?? ""),
    p_price: remove ? "" : String(form.get("price") ?? ""),
    p_starts: starts, p_ends: ends,
  }, remove ? "Promoción quitada." : "Promoción guardada.");
}
