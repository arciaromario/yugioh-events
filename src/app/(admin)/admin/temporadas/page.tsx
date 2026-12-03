import { AreaHeader, Empty } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import type { Season } from "@/lib/ranking";
import { getSessionProfile } from "@/lib/supabase/server";
import { SeasonForm } from "./SeasonForm";
import { SeasonRow } from "./SeasonRow";

/** Temporadas del ranking (RF-38, RF-76): crear, editar las fechas y borrar. */
export default async function TemporadasPage() {
  const { supabase } = await getSessionProfile();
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
    <>
      <AreaHeader title="Temporadas">
        Cada temporada tiene su propio ranking: todos empiezan en 1500 y cuentan solo las partidas confirmadas entre sus fechas.
        El Elo histórico no cambia.
      </AreaHeader>
      <div className="flex max-w-2xl flex-col gap-6">

      <section aria-labelledby="sec-nueva" className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h2 id="sec-nueva" className="font-display text-lg font-bold">Nueva temporada</h2>
        <SeasonForm values={suggestion} submitLabel="Crear temporada" />
      </section>

      <section aria-labelledby="sec-lista" className="flex flex-col gap-2">
        <h2 id="sec-lista" className="font-display text-lg font-bold">Temporadas creadas</h2>
        {seasons.length === 0 ? (
          <Empty>Aún no hay temporadas. El ranking muestra solo el histórico.</Empty>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {seasons.map((s) => (
              <SeasonRow key={s.id} id={s.id} name={s.name} starts={s.starts_on} ends={s.ends_on}
                range={`${day(s.starts_on)} – ${day(s.ends_on)}`} />
            ))}
          </ul>
        )}
      </section>
    </div>
    </>
  );
}
