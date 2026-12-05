import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import type { RegistrationStatus, StandingRow } from "@/lib/tournament";

const pct = (v: number) => `${Math.round(v * 100)}`;

/** Clasificación del suizo en vivo, con desempates (RF-32, RF-33, RF-34). */
export function Standings({ rows, topCut, me, statusOf = {}, links = true }: {
  rows: StandingRow[]; topCut: number; me?: string; statusOf?: Record<string, RegistrationStatus>;
  /** Sin conexión no se enlaza a los perfiles (no se pueden abrir). */
  links?: boolean;
}) {
  // Ya no hay empates; la columna E solo aparece en torneos antiguos que los tuvieron.
  const hasDraws = rows.some((r) => r.draws > 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <caption className="sr-only">Clasificación de la fase suiza</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs text-mute">
            <th scope="col" className="w-8 py-2 pr-2 font-semibold">#</th>
            <th scope="col" className="py-2 pr-2 font-semibold">Jugador</th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">Pts</th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">{hasDraws
              ? <abbr title="Victorias-Empates-Derrotas" className="no-underline">V-E-D</abbr>
              : <abbr title="Victorias-Derrotas" className="no-underline">V-D</abbr>}</th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold"><abbr title="% de victorias de los rivales" className="no-underline">OMW</abbr></th>
            <th scope="col" className="py-2 text-right font-semibold"><abbr title="% de juegos ganados" className="no-underline">GW</abbr></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.playerId}
              className={`border-b border-line ${r.player.id === me ? "bg-brand/6" : ""} ${topCut > 0 && r.position === topCut ? "border-b-2 border-b-gold/60" : ""}`}>
              <td className={`py-2 pr-2 font-display font-bold ${topCut > 0 && r.position <= topCut ? "text-gold" : "text-mute"}`}>{r.position}</td>
              <td className="py-2 pr-2">
{links ? (
                  <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`} className="flex min-h-11 items-center gap-2 font-semibold">
                  <Avatar alias={r.player.alias} url={r.player.avatar_url} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate">{r.player.alias}</span>
                    {statusOf[r.player.id] === "dropped" && <span className="block text-xs font-normal text-mute">Retirado</span>}
                    {statusOf[r.player.id] === "disqualified" && <span className="block text-xs font-normal text-danger">Descalificado</span>}
                  </span>
                </Link>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 font-semibold">
                  <Avatar alias={r.player.alias} url={r.player.avatar_url} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate">{r.player.alias}</span>
                    {statusOf[r.player.id] === "dropped" && <span className="block text-xs font-normal text-mute">Retirado</span>}
                    {statusOf[r.player.id] === "disqualified" && <span className="block text-xs font-normal text-danger">Descalificado</span>}
                  </span>
                </div>
                )}
              </td>
              <td className="py-2 pr-2 text-right font-display text-base font-bold">{r.points}</td>
              <td className="py-2 pr-2 text-right whitespace-nowrap">{hasDraws ? `${r.wins}-${r.draws}-${r.losses}` : `${r.wins}-${r.losses}`}</td>
              <td className="py-2 pr-2 text-right text-mute">{pct(r.omw)}</td>
              <td className="py-2 text-right text-mute">{pct(r.gwp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {topCut > 0 && (
        <p className="mt-2 flex items-center gap-2 text-xs text-mute">
          <span aria-hidden className="h-0.5 w-5 bg-gold/60" /> Corte del top {topCut}: los primeros {topCut} pasan a la eliminación directa.
        </p>
      )}
    </div>
  );
}
