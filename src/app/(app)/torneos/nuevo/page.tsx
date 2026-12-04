import { redirect } from "next/navigation";
import { PlanRequired } from "@/components/PlanRequired";
import { TournamentForm } from "@/components/TournamentForm";
import { PageHeader } from "@/components/ui";
import { cheapestWith, featureValue, loadMyPlan, loadPlans } from "@/lib/plans";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize } from "@/lib/types";
import { createTournament } from "./actions";

/** Crear un torneo (RF-66): organizadores con un plan de pago (RF-160). Quien lo crea queda como dueño. */
export default async function NuevoTorneoPage() {
  const { supabase, profile } = await getSessionProfile();
  if (!canOrganize(profile)) redirect("/torneos");
  const [settings, { plans }] = await Promise.all([loadSettings(supabase), loadPlans(supabase)]);
  const { plan } = await loadMyPlan(supabase, plans);
  if (featureValue(plan, "tournaments.organize") < 1) {
    const needed = cheapestWith(plans, "tournaments.organize");
    return (
      <div>
        <PageHeader title="Nuevo torneo" />
        <PlanRequired title="Organizar torneos necesita un plan">
          Eres organizador, pero tu plan {plan.name} no incluye crear torneos
          {needed ? `: necesitas el plan ${needed.name} o superior` : ""}. Los torneos que ya organizas los sigues gestionando igual.
        </PlanRequired>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Nuevo torneo" />
      <p className="mb-5 text-sm text-mute">
        Quedarás como dueño y lo gestionarás desde su página; los co-organizadores se añaden en sus Ajustes.
        {` El cupo máximo es de ${settings.organizer_max_capacity} jugadores y puedes tener ${settings.organizer_max_open} ${settings.organizer_max_open === 1 ? "torneo" : "torneos"} sin terminar a la vez.`}
      </p>
      <TournamentForm
        formats={settings.game_formats}
        action={createTournament}
        submitLabel="Crear torneo"
        maxCapacity={settings.organizer_max_capacity}
      />
    </div>
  );
}
