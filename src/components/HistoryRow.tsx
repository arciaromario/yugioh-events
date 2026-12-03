import Link from "next/link";
import { formatDate } from "@/lib/datetime";
import type { HistoryMatch } from "@/lib/history";

const RESULT = {
  win: { letter: "V", label: "Victoria", tone: "bg-ok/12 text-ok" },
  draw: { letter: "E", label: "Empate", tone: "bg-gold/15 text-gold" },
  loss: { letter: "D", label: "Derrota", tone: "bg-danger/12 text-danger" },
} as const;

/**
 * Fila de una partida del historial: resultado, rival, marcador, torneo, ronda,
 * fecha y cambio de Elo. Toda la fila enlaza al torneo (o al duelo, si fue amistoso).
 */
export function HistoryRow({ m, showRival = true, inGroup = false }: {
  m: HistoryMatch;
  showRival?: boolean;
  /** Dentro de un grupo por torneo: la fila no repite el torneo ni la fecha. */
  inGroup?: boolean;
}) {
  const r = RESULT[m.myGames > m.theirGames ? "win" : m.myGames < m.theirGames ? "loss" : "draw"];
  const note = !m.rival ? "Bye" : m.walkover ? "Por abandono" : null;
  return (
    <li className="relative grid min-h-16 grid-cols-[2rem_minmax(0,1fr)_auto_3rem] items-center gap-3 py-2 has-[a:hover]:bg-card">
      <span aria-label={r.label} className={`flex size-8 items-center justify-center rounded-md text-sm font-bold ${r.tone}`}>
        {r.letter}
      </span>
      <span className="min-w-0">
        <Link href={m.href} className="block truncate font-semibold after:absolute after:inset-0">
          {showRival ? (m.rival ? `vs ${m.rival.alias}` : "Bye") : m.tournament}
        </Link>
        <span className="block truncate text-xs text-mute">
          {(inGroup ? [m.round, note] : [showRival ? m.tournament : null, m.round, formatDate(m.playedAt), note]).filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="font-display font-bold tabular-nums">{m.myGames}-{m.theirGames}</span>
      <span className="text-right text-sm tabular-nums">
        {m.delta === null ? (
          <span className="text-mute" aria-label="Sin cambio de Elo">—</span>
        ) : (
          <span className={`font-semibold whitespace-nowrap ${m.delta > 0 ? "text-ok" : m.delta < 0 ? "text-danger" : "text-mute"}`}>
            {m.delta > 0 ? "+" : m.delta < 0 ? "−" : "±"}{Math.abs(m.delta)}
          </span>
        )}
      </span>
    </li>
  );
}
