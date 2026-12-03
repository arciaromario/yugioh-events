import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/ActionButton";
import { AreaHeader } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import { recalcElo } from "./actions";

type Mismatch = { player_id: string; alias: string; elo: number; expected_elo: number; matches_played: number; expected_matches: number };

/**
 * Herramientas de Elo (RF-77): comprobar que el Elo de cada perfil coincide con su
 * historial y recalcularlo todo.
 */
export default async function EloPage() {
  const { supabase } = await getSessionProfile();
  const { data, error } = await supabase.rpc("admin_elo_check");
  const rows = (data ?? []) as Mismatch[];

  return (
    <>
      <AreaHeader title="Elo">
        El Elo de cada jugador tiene que ser el de su primera partida más lo que ganó o perdió en cada una, y sus partidas, las de su historial.
      </AreaHeader>
      <div className="flex max-w-2xl flex-col gap-8">

      <section aria-labelledby="sec-check" className="flex flex-col gap-3">
        <h2 id="sec-check" className="font-display text-xl font-bold">Comprobación</h2>
        {error ? (
          <p role="alert" className="text-sm text-danger">No se pudo comprobar: {error.message}</p>
        ) : rows.length === 0 ? (
          <p role="status" className="flex items-center gap-2 rounded-xl border border-ok/40 bg-ok/10 p-4 text-sm font-semibold">
            <CheckCircle2 aria-hidden className="size-5 shrink-0 text-ok" />
            Todo cuadra: el Elo y las partidas de cada perfil coinciden con su historial.
          </p>
        ) : (
          <>
            <p role="alert" className="text-sm text-danger">
              {rows.length} {rows.length === 1 ? "perfil no cuadra" : "perfiles no cuadran"} con su historial. Recalcular el Elo lo corrige.
            </p>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-card text-left text-xs text-mute">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">Jugador</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Elo</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Según historial</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Partidas</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Según historial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line tabular-nums">
                  {rows.map((r) => (
                    <tr key={r.player_id}>
                      <th scope="row" className="px-3 py-2 text-left font-semibold">
                        <Link href={`/admin/usuarios/${r.player_id}`} className="text-brand hover:underline">{r.alias}</Link>
                      </th>
                      <td className={`px-3 py-2 text-right ${r.elo !== r.expected_elo ? "font-bold text-danger" : ""}`}>{r.elo}</td>
                      <td className="px-3 py-2 text-right">{r.expected_elo}</td>
                      <td className={`px-3 py-2 text-right ${r.matches_played !== r.expected_matches ? "font-bold text-danger" : ""}`}>{r.matches_played}</td>
                      <td className="px-3 py-2 text-right">{r.expected_matches}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="sec-recalc" className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 id="sec-recalc" className="font-display text-xl font-bold">Recalcular todo</h2>
        <p className="text-sm text-mute">
          Reproduce todas las partidas confirmadas desde el principio con la configuración actual (Elo inicial y factores K).
          Úsalo tras cambiar la configuración o si la comprobación encuentra diferencias. El ranking puede cambiar.
        </p>
        <div className="self-start">
          <ActionButton icon="shuffle" label="Recalcular el Elo" action={recalcElo}
            confirm={{ text: "¿Recalcular el Elo de todos? Se reproducen todas las partidas confirmadas y el ranking puede cambiar.", cta: "Recalcular" }} />
        </div>
      </section>
      </div>
    </>
  );
}
