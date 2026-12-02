import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { createTournament } from "@/app/actions";
import { TournamentForm } from "@/components/TournamentForm";

/** Crear un torneo (RF-10). */
export default async function NuevoTorneoPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");
  const { data: settings } = await supabase.from("app_settings").select("game_formats").single();

  return (
    <>
      <PageHeader title="Nuevo torneo" />
      <TournamentForm formats={settings?.game_formats ?? ["Avanzado (TCG)"]} action={createTournament} submitLabel="Crear torneo" />
    </>
  );
}
