import { AreaHeader } from "@/components/ui";
import { loadPlans } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { NotificationPlansForm } from "./NotificationPlansForm";
import { PlanForm, SubscriptionSettingsForm } from "./PlanForm";
import { PromoForm } from "./PromoForm";

/** Planes (RF-142, RF-143, RF-148): nombre, precio y ventajas de cada uno, sus promociones (RF-165), qué avisos son de pago (RF-155) y cómo se cobra. */
export default async function PlanesPage() {
  const { supabase } = await getSessionProfile();
  const [{ plans, features }, { data: settings }, { data: kindPlans }] = await Promise.all([
    loadPlans(supabase),
    supabase.from("app_settings").select("subscription_grace_days, payment_instructions").eq("id", 1).single(),
    supabase.from("notification_kind_plans").select("kind, min_plan"),
  ]);
  const rules = Object.fromEntries((kindPlans ?? []).map((r) => [r.kind, r.min_plan as string]));
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <AreaHeader title="Planes">Cada cambio vale desde ya para todos los que tienen ese plan y queda en la bitácora.</AreaHeader>
      {plans.map((p) => (
        <div key={p.key} className="flex flex-col gap-3">
          <PlanForm plan={p} features={features} />
          {p.key !== "free" && <PromoForm plan={p} />}
        </div>
      ))}
      <NotificationPlansForm plans={plans} rules={rules} />
      <SubscriptionSettingsForm grace={settings?.subscription_grace_days ?? 3} instructions={settings?.payment_instructions ?? ""} />
    </div>
  );
}
