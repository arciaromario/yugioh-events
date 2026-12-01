import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { CreateTournamentForm } from "./CreateTournamentForm";

export default async function AdminPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");
  const { data: settings } = await supabase.from("app_settings").select("game_formats").single();

  return (
    <>
      <PageHeader title="Nuevo torneo" />
      <CreateTournamentForm formats={settings?.game_formats ?? ["Avanzado (TCG)"]} />
    </>
  );
}
