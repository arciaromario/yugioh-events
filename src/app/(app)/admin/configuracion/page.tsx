import { CalendarRange, ChevronRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader, buttonClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { SettingsForm } from "./SettingsForm";

/** Acción de GitHub que sincroniza el catálogo de cartas (RF-45, RF-50). */
const SYNC_WORKFLOW = "https://github.com/arciaromario/yugioh-events/actions/workflows/sync-cards.yml";

/** Configuración de la app (RF-44): formatos, Elo, resultados, estructura y temporadas. */
export default async function ConfiguracionPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/torneos");
  const [settings, { data: sync }] = await Promise.all([
    loadSettings(supabase),
    supabase.from("card_sync").select("*").eq("id", 1).maybeSingle(),
  ]);
  const numbers = new Intl.NumberFormat("es");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Configuración" />
      <SettingsForm settings={settings} />
      <section aria-labelledby="sec-cartas" className="flex flex-col gap-3">
        <div>
          <h2 id="sec-cartas" className="font-display text-xl font-bold">Catálogo de cartas</h2>
          <p className="text-sm text-mute">
            Se sincroniza solo cada día desde YGOPRODeck (datos y banlist) y YAML Yugi (textos en español), y
            únicamente descarga si hay una versión nueva.
          </p>
        </div>
        {sync?.synced_at ? (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
            {[
              ["Cartas", numbers.format(sync.card_count)],
              ["Con español", numbers.format(sync.spanish_count)],
              ["Versión", sync.db_version ?? "—"],
              ["Última sincronización", formatDateTime(sync.synced_at)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5 bg-card px-3 py-2">
                <dt className="text-xs font-semibold text-mute">{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-4 text-sm text-mute">El catálogo aún no se ha sincronizado.</p>
        )}
        <a href={SYNC_WORKFLOW} target="_blank" rel="noopener noreferrer" className={`${buttonClass("secondary")} self-start`}>
          Sincronizar ahora en GitHub <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only">(se abre en otra pestaña)</span>
        </a>
        <p className="text-xs text-mute">Se abre la acción «Sincronizar cartas»: pulsa «Run workflow». Tarda un par de minutos.</p>
      </section>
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
