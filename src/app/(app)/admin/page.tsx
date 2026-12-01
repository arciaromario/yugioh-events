import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader, linkClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { createTournament } from "@/app/actions";
import { TournamentForm } from "@/components/TournamentForm";

export default async function AdminPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");
  const { data: settings } = await supabase.from("app_settings").select("game_formats").single();

  return (
    <>
      <Link href="/torneos" className={linkClass}><ArrowLeft aria-hidden className="size-4" /> Torneos</Link>
      <PageHeader title="Nuevo torneo" />
      <TournamentForm formats={settings?.game_formats ?? ["Avanzado (TCG)"]} action={createTournament} submitLabel="Crear torneo" />
    </>
  );
}
