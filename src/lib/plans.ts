import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Suscripciones (RF-142 a RF-160, docs/extension-suscripciones.html). Quien decide es
 * Postgres (private.entitlement); aquí solo se lee para mostrarlo.
 */
export type PlanColor = "brand" | "gold";

export interface Plan {
  key: string;
  name: string;
  description: string | null;
  price_text: string | null;
  sort: number;
  color: PlanColor | null;
  is_active: boolean;
  /** Promoción (RF-165): texto destacado, precio rebajado y fechas en que vale (null = sin límite). */
  promo_label: string | null;
  promo_price_text: string | null;
  promo_starts_at: string | null;
  promo_ends_at: string | null;
  /** Valor de cada ventaja: 0/1 en las de sí o no; un número o null (sin límite) en las demás. */
  values: Record<string, number | null>;
}

export interface Feature {
  key: string;
  name: string;
  kind: "flag" | "limit";
  description: string | null;
}

export interface MyPlan {
  plan: Plan;
  ends_at: string | null;
  in_grace: boolean;
  grace_until: string | null;
}

/** Mayor que cualquier límite real: así devuelve Postgres «sin límite». */
export const UNLIMITED = 2147483647;

export async function loadPlans(supabase: SupabaseClient): Promise<{ plans: Plan[]; features: Feature[] }> {
  const [{ data: plans }, { data: features }, { data: values }] = await Promise.all([
    supabase.from("plans").select("key, name, description, price_text, sort, color, is_active, promo_label, promo_price_text, promo_starts_at, promo_ends_at").order("sort"),
    supabase.from("features").select("key, name, kind, description").order("sort"),
    supabase.from("plan_features").select("plan_key, feature_key, value"),
  ]);
  return {
    plans: (plans ?? []).map((p) => ({
      ...(p as Omit<Plan, "values">),
      values: Object.fromEntries((values ?? []).filter((v) => v.plan_key === p.key).map((v) => [v.feature_key, v.value])),
    })),
    features: (features ?? []) as Feature[],
  };
}

/** Plan vigente del jugador con sesión, con sus ventajas. */
export async function loadMyPlan(supabase: SupabaseClient, plans?: Plan[]): Promise<MyPlan> {
  const [{ data }, list] = await Promise.all([
    supabase.rpc("my_plan"),
    plans ? Promise.resolve(plans) : loadPlans(supabase).then((r) => r.plans),
  ]);
  const info = (data ?? { key: "free" }) as { key: string; ends_at: string | null; in_grace: boolean; grace_until: string | null };
  const plan = list.find((p) => p.key === info.key) ?? list[0];
  return { plan, ends_at: info.ends_at ?? null, in_grace: Boolean(info.in_grace), grace_until: info.grace_until ?? null };
}

/** Valor de una ventaja en un plan: 0 si no la tiene, UNLIMITED si no tiene límite. */
export function featureValue(plan: Plan, feature: string): number {
  if (!(feature in plan.values)) return 0;
  return plan.values[feature] ?? UNLIMITED;
}

/** El plan más barato que da al menos `min` en esa ventaja (para decir «con Duelista Experto…»). */
export function cheapestWith(plans: Plan[], feature: string, min = 1): Plan | undefined {
  return plans.filter((p) => p.is_active && featureValue(p, feature) >= min).sort((a, b) => a.sort - b.sort)[0];
}

export function formatFeature(f: Feature, value: number | null | undefined): string {
  if (f.kind === "flag") return value ? "Sí" : "No";
  if (value === null) return "Sin límite";
  return value ? String(value) : "No";
}

/** Verificación de cada jugador con plan de pago (RF-152): id → plan. */
export type PlanBadges = Map<string, { key: string; name: string; color: PlanColor }>;

export async function loadBadges(supabase: SupabaseClient, userIds: string[]): Promise<PlanBadges> {
  const ids = [...new Set(userIds)].slice(0, 200);
  if (ids.length === 0) return new Map();
  const [{ data }, { data: plans }] = await Promise.all([
    supabase.rpc("plan_badges", { p_users: ids }),
    supabase.from("plans").select("key, name, color"),
  ]);
  const byKey = new Map((plans ?? []).map((p) => [p.key as string, p]));
  const out: PlanBadges = new Map();
  for (const row of (data ?? []) as { user_id: string; plan_key: string }[]) {
    const p = byKey.get(row.plan_key);
    if (p?.color) out.set(row.user_id, { key: row.plan_key, name: p.name as string, color: p.color as PlanColor });
  }
  return out;
}

/** Solicitud de cambio de plan (RF-161 a RF-163). */
export interface PlanRequest {
  id: string;
  plan_key: string;
  months: number;
  note: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  /** Promoción con la que se pidió (RF-165), p. ej. «Lanzamiento · 1,50 $ al mes». */
  promo: string | null;
  created_at: string;
  resolved_at: string | null;
  admin_note: string | null;
}

/** La última solicitud del jugador con sesión (la pendiente, si la hay). */
export async function loadMyRequest(supabase: SupabaseClient, userId: string): Promise<PlanRequest | null> {
  const { data } = await supabase.from("plan_requests")
    .select("id, plan_key, months, note, status, created_at, resolved_at, admin_note, promo")
    .eq("user_id", userId).neq("status", "cancelled").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (data as PlanRequest | null) ?? null;
}

export interface ActivePromo { label: string | null; price: string | null; ends_at: string | null }

/** La promoción del plan si vale ahora (la misma regla que private.plan_promo en Postgres). */
export function activePromo(plan: Pick<Plan, "promo_label" | "promo_price_text" | "promo_starts_at" | "promo_ends_at">, now = Date.now()): ActivePromo | null {
  if (!plan.promo_label && !plan.promo_price_text) return null;
  if (plan.promo_starts_at && Date.parse(plan.promo_starts_at) > now) return null;
  if (plan.promo_ends_at && Date.parse(plan.promo_ends_at) <= now) return null;
  return { label: plan.promo_label, price: plan.promo_price_text, ends_at: plan.promo_ends_at };
}

export const monthsLabel = (m: number) => (m === 1 ? "1 mes" : m === 12 ? "1 año" : `${m} meses`);
