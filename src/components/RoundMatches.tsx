import type { ReactNode } from "react";
import type { RegistrationStatus, TournamentMatch, TournamentRound } from "@/lib/tournament";

const STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Pendiente", tone: "text-mute" },
  reported: { label: "Por confirmar", tone: "text-gold" },
  disputed: { label: "En disputa", tone: "text-danger" },
  confirmed: { label: "Confirmada", tone: "text-ok" },
};

const OUT: Partial<Record<RegistrationStatus, string>> = { dropped: "retirado", disqualified: "descalificado" };

/** Alias con la marca de retirado o descalificado, si corresponde. */
function Name({ alias, status, align }: { alias: string; status?: RegistrationStatus; align?: "right" }) {
  const out = status ? OUT[status] : undefined;
  return (
    <span className={`min-w-0 truncate font-semibold ${align === "right" ? "text-right" : ""} ${out ? "text-mute line-through decoration-1" : ""}`}>
      {alias}{out && <span className="sr-only"> ({out})</span>}
    </span>
  );
}

/**
 * Emparejamientos y resultados de una ronda (RF-25). En la gestión del torneo,
 * `control` añade bajo cada partida los botones para fijar, validar o corregir su
 * resultado; la app de jugadores no lo pasa y así no carga ese código.
 */
export function RoundMatches({ round: r, me, statusOf, control }: {
  round: TournamentRound;
  me?: string;
  statusOf: Record<string, RegistrationStatus>;
  control?: (m: TournamentMatch) => ReactNode;
}) {
  return (
    <ol className="divide-y divide-line rounded-xl border border-line">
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
                  <Name alias={m.p1.alias} status={statusOf[m.p1.id]} align="right" />
                  <span className="font-display font-bold tabular-nums">{shown ? `${m.p1Games}-${m.p2Games}` : "vs"}</span>
                  <Name alias={m.p2.alias} status={statusOf[m.p2.id]} />
                </span>
              ) : (
                <span className="text-sm"><b>{m.p1.alias}</b> <span className="text-mute">descansa (bye, cuenta como victoria)</span></span>
              )}
              <span className={`text-xs font-semibold ${m.walkover ? "text-mute" : s.tone}`}>{m.p2 ? (m.walkover ? "Por abandono" : s.label) : ""}</span>
            </div>
            {control?.(m)}
          </li>
        );
      })}
    </ol>
  );
}
