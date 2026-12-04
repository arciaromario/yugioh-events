import { redirect } from "next/navigation";
import { TournamentForm } from "@/components/TournamentForm";
import { PageHeader } from "@/components/ui";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { canOrganize } from "@/lib/types";
import { createTournament } from "./actions";

/** Crear un torneo (RF-66), solo organizadores. Quien lo crea queda como dueño. */
export default async function NuevoTorneoPage() {
  const { supabase, profile } = await getSessionProfile();
  if (!canOrganize(profile)) redirect("/torneos");
  const settings = await loadSettings(supabase);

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
