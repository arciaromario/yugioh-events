import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TournamentForm } from "@/components/TournamentForm";
import { PageHeader, linkClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Tournament } from "@/lib/types";
import { updateTournament } from "../actions";

/** Edit a tournament that hasn't started yet (RF-11). */
export default async function EditarTorneoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect(`/torneos/${id}`);
  const [{ data: t }, { data: settings }] = await Promise.all([
    supabase.from("tournaments").select("*").eq("id", id).maybeSingle<Tournament>(),
    supabase.from("app_settings").select("game_formats").single(),
  ]);
  if (!t) notFound();
  if (!["draft", "published", "registration_closed"].includes(t.status)) redirect(`/torneos/${id}`);

  return (
    <>
      <Link href={`/torneos/${id}`} className={linkClass}><ArrowLeft aria-hidden className="size-4" /> {t.name}</Link>
      <PageHeader title="Editar torneo" />
      <TournamentForm
        formats={settings?.game_formats ?? []}
        tournament={t}
        action={updateTournament.bind(null, id)}
        submitLabel="Guardar cambios"
      />
    </>
  );
}
