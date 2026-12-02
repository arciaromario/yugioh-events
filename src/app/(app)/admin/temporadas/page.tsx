import { redirect } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { Empty, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import type { Season } from "@/lib/ranking";
import { getSessionProfile } from "@/lib/supabase/server";
import { deleteSeason } from "./actions";
import { SeasonForm } from "./SeasonForm";

/** Temporadas del ranking (RF-38): el admin las crea y las borra. */
export default async function TemporadasPage() {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") redirect("/ranking");
  const { data } = await supabase.from("seasons").select("id, name, starts_on, ends_on").order("starts_on", { ascending: false });
  const seasons = (data ?? []) as Season[];

  // Sugerencia: el trimestre actual.
  const now = new Date();
  const q = Math.floor(now.getMonth() / 3);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const suggestion = {
    name: `T${q + 1} ${now.getFullYear()}`,
    starts: iso(new Date(Date.UTC(now.getFullYear(), q * 3, 1))),
    ends: iso(new Date(Date.UTC(now.getFullYear(), q * 3 + 3, 0))),
  };
  const day = (d: string) => formatDate(`${d}T12:00:00Z`);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Temporadas" />
      <p className="text-sm text-mute">
        Cada temporada tiene su propio ranking: todos empiezan en 1500 y cuentan solo las partidas confirmadas entre sus fechas.
        El Elo histórico no cambia.
      </p>

      <section aria-labelledby="sec-nueva" className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h2 id="sec-nueva" className="font-display text-lg font-bold">Nueva temporada</h2>
        <SeasonForm suggestion={suggestion} />
      </section>

      <section aria-labelledby="sec-lista" className="flex flex-col gap-2">
        <h2 id="sec-lista" className="font-display text-lg font-bold">Temporadas creadas</h2>
        {seasons.length === 0 ? (
          <Empty>Aún no hay temporadas. El ranking muestra solo el histórico.</Empty>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {seasons.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  <span className="block font-semibold">{s.name}</span>
                  <span className="text-sm text-mute">{day(s.starts_on)} – {day(s.ends_on)}</span>
                </span>
                <ActionButton
                  small icon="trash" variant="danger-outline" label="Borrar"
                  action={deleteSeason.bind(null, s.id)}
                  confirm={{ text: `¿Borrar «${s.name}»? Su pestaña desaparece del ranking; las partidas y el Elo histórico no cambian.`, cta: "Borrar" }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
