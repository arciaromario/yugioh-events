import { AreaHeader } from "@/components/ui";
import { loadPlans } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { PlanForm, SubscriptionSettingsForm } from "./PlanForm";

/** Planes (RF-142, RF-143, RF-148): nombre, precio y ventajas de cada uno, y cómo se cobra. */
export default async function PlanesPage() {
  const { supabase } = await getSessionProfile();
  const [{ plans, features }, { data: settings }] = await Promise.all([
    loadPlans(supabase),
    supabase.from("app_settings").select("subscription_grace_days, payment_instructions").eq("id", 1).single(),
  ]);
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <AreaHeader title="Planes">Cada cambio vale desde ya para todos los que tienen ese plan y queda en la bitácora.</AreaHeader>
      {plans.map((p) => <PlanForm key={p.key} plan={p} features={features} />)}
      <SubscriptionSettingsForm grace={settings?.subscription_grace_days ?? 3} instructions={settings?.payment_instructions ?? ""} />
    </div>
  );
}
