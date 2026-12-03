import { TournamentForm } from "@/components/TournamentForm";
import { AreaHeader } from "@/components/ui";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/types";
import { createTournament } from "../actions";

/** Crear un torneo (RF-66). Quien lo crea queda como dueño. */
export default async function NuevoTorneoPage() {
  const { supabase, profile } = await getSessionProfile();
  const settings = await loadSettings(supabase);
  const admin = isAdmin(profile);

  return (
    <div className="max-w-xl">
      <AreaHeader title="Nuevo torneo">
        Quedarás como dueño: podrás añadir co-organizadores desde sus Ajustes.
        {!admin && ` Como organizador, el cupo máximo es de ${settings.organizer_max_capacity} jugadores y puedes tener ${settings.organizer_max_open} ${settings.organizer_max_open === 1 ? "torneo" : "torneos"} sin terminar a la vez.`}
      </AreaHeader>
      <TournamentForm
        formats={settings.game_formats}
        action={createTournament}
        submitLabel="Crear torneo"
        maxCapacity={admin ? 64 : settings.organizer_max_capacity}
      />
    </div>
  );
}
