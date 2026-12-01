import type { TournamentRound } from "@/lib/tournament";
import { AdminResult } from "./AdminResult";

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Pendiente", tone: "text-mute" },
  reported: { label: "Por confirmar", tone: "text-gold" },
  disputed: { label: "En disputa", tone: "text-danger" },
  confirmed: { label: "Confirmada", tone: "text-ok" },
};

/** Emparejamientos y resultados de cada ronda, con la más reciente abierta (RF-25). */
export function Rounds({ tournamentId, rounds, me, isAdmin, bestOf }: {
  tournamentId: string; rounds: TournamentRound[]; me?: string; isAdmin: boolean; bestOf: 1 | 3;
}) {
  return (
    <div className="flex flex-col gap-2">
      {rounds.map((r, i) => (
        <details key={r.number} open={i === 0} className="group rounded-xl border border-line">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
            <span className="font-semibold">{r.phase === "top" ? "Top cut" : `Ronda ${r.number}`}</span>
            <span className="text-sm text-mute tabular-nums">{r.confirmed}/{r.matches.length} confirmadas</span>
          </summary>
          <ol className="divide-y divide-line border-t border-line">
            {r.matches.map((m) => {
              const mine = m.p1.id === me || m.p2?.id === me;
              const s = STATUS[m.status];
              const shown = m.status !== "pending" && m.p1Games !== null;
              return (
                <li key={m.id} className={`flex flex-col gap-2 px-4 py-3 ${mine ? "bg-brand/6" : ""}`}>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                    <span className="text-xs whitespace-nowrap text-mute">Mesa {m.table}</span>
                    {m.p2 ? (
                      <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-sm">
                        <span className="truncate text-right font-semibold">{m.p1.alias}</span>
                        <span className="font-display font-bold tabular-nums">{shown ? `${m.p1Games}-${m.p2Games}` : "vs"}</span>
                        <span className="truncate font-semibold">{m.p2.alias}</span>
                      </span>
                    ) : (
                      <span className="text-sm"><b>{m.p1.alias}</b> <span className="text-mute">descansa (bye, cuenta como victoria)</span></span>
                    )}
                    <span className={`text-xs font-semibold ${s.tone}`}>{m.p2 ? s.label : ""}</span>
                  </div>
                  {isAdmin && m.p2 && m.status !== "confirmed" && (
                    <AdminResult
                      tournamentId={tournamentId}
                      matchId={m.id}
                      p1={m.p1.alias}
                      p2={m.p2.alias}
                      status={m.status}
                      reported={m.p1Games !== null && m.p2Games !== null ? [m.p1Games, m.p2Games] : null}
                      bestOf={bestOf}
                      allowDraw={r.phase === "swiss"}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      ))}
    </div>
  );
}
