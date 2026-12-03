import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { formatDate } from "@/lib/datetime";
import { expiresIn, type DuelPhase } from "@/lib/domain/duels";
import { scoreFor, type Duel } from "@/lib/duels";
import { RespondButtons } from "./DuelActions";

/** Texto corto del estado de un duelo para quien lo mira. */
export function phaseLabel(phase: DuelPhase, d: Duel, me: string): string {
  const s = scoreFor(d, me);
  switch (phase) {
    case "received": return `Te reta · ${expiresIn(d.expiresAt)}`;
    case "sent": return `Esperando respuesta · ${expiresIn(d.expiresAt)}`;
    case "to_report": return "Pon el resultado cuando terminéis";
    case "to_confirm": return "Confirma el resultado";
    case "waiting": return "Esperando a que tu rival confirme";
    case "disputed": return "En disputa: decide un admin";
    case "done": return s && s.mine > s.theirs ? "Victoria" : "Derrota";
    case "declined": return "Rechazado";
    case "cancelled": return "Cancelado";
    case "expired": return "Caducado sin respuesta";
  }
}

const TONE: Partial<Record<DuelPhase, string>> = {
  received: "text-brand", to_confirm: "text-brand", to_report: "text-brand", disputed: "text-danger",
};

/** Fila de un duelo en la pantalla Jugar. Un reto recibido se acepta o rechaza sin entrar. */
export function DuelRow({ duel: d, phase, me }: { duel: Duel; phase: DuelPhase; me: string }) {
  const rival = d.from.id === me ? d.to : d.from;
  const s = scoreFor(d, me);
  const delta = d.match?.delta[me];
  const when = d.match?.confirmedAt ?? d.respondedAt ?? d.createdAt;
  return (
    <li className="flex flex-col gap-2 py-2">
      <Link href={`/duelos/${d.id}`} className="flex min-h-14 items-center gap-3 rounded-lg hover:bg-card">
        <Avatar alias={rival.alias} url={rival.avatar_url} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">vs {rival.alias}</span>
          <span className={`block truncate text-sm ${TONE[phase] ?? "text-mute"}`}>
            {phaseLabel(phase, d, me)}
          </span>
          <span className="block truncate text-xs text-mute">Bo{d.bestOf} · {formatDate(when)}</span>
        </span>
        {phase === "done" && s ? (
          <span className="flex shrink-0 flex-col items-end">
            <span className="font-display text-lg font-bold tabular-nums">{s.mine}-{s.theirs}</span>
            {delta !== undefined ? (
              <span className={`text-sm font-semibold tabular-nums ${delta > 0 ? "text-ok" : delta < 0 ? "text-danger" : "text-mute"}`}>
                {delta > 0 ? "+" : delta < 0 ? "−" : "±"}{Math.abs(delta)}
              </span>
            ) : (
              <span className="text-xs text-mute">sin Elo</span>
            )}
          </span>
        ) : (
          <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
        )}
      </Link>
      {phase === "received" && <RespondButtons challengeId={d.id} />}
    </li>
  );
}
