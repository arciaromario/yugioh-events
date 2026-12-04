import { PlanRequired } from "@/components/PlanRequired";
import { PageHeader } from "@/components/ui";
import { cheapestWith, featureValue, loadMyPlan, loadPlans } from "@/lib/plans";
import { loadLinkOptions } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { Composer } from "./Composer";

/**
 * Nueva publicación (RF-115, RF-116): fotos, pie de foto y comentarios sí o no. Publicar y
 * cuántas fotos caben dependen del plan (RF-153); Postgres lo vuelve a comprobar.
 */
export default async function NuevaPublicacionPage() {
  const { supabase, user } = await getSessionProfile();
  const { plans } = await loadPlans(supabase);
  const { plan } = await loadMyPlan(supabase, plans);
  const allowed = featureValue(plan, "posts.publish") > 0;
  const needed = cheapestWith(plans, "posts.publish");
  const linkOptions = allowed ? await loadLinkOptions(supabase, user!.id) : { tournaments: [], recipes: [] };
  return (
    <>
      <PageHeader title="Nueva publicación" />
      {allowed ? (
        <Composer userId={user!.id} maxPhotos={Math.min(featureValue(plan, "posts.max_photos"), 10)} linkOptions={linkOptions} />
      ) : (
        <PlanRequired title="Publicar fotos es de los planes de pago">
          Con tu plan {plan.name} ves, comentas y das me gusta a las publicaciones de todos.
          {needed ? ` Para publicar las tuyas necesitas el plan ${needed.name} o superior.` : ""}
        </PlanRequired>
      )}
    </>
  );
}
