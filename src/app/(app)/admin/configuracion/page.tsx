import { CalendarRange, ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { SettingsForm } from "./SettingsForm";

/** Configuración de la app (RF-44): formatos, Elo, resultados, estructura y temporadas. */
export default async function ConfiguracionPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");
  const settings = await loadSettings(supabase);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Configuración" />
      <SettingsForm settings={settings} />
      <Link href="/admin/temporadas" className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 py-2 hover:border-brand">
        <CalendarRange aria-hidden className="size-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Temporadas del ranking</span>
          <span className="block text-sm text-mute">Crear o borrar periodos con su propio ranking</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
      </Link>
    </div>
  );
}
