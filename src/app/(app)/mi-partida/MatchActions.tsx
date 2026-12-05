"use client";

import { AlertTriangle, Clock } from "lucide-react";
import { useState, useTransition } from "react";
import { confirmResult, disputeResult, reportResult, type ActionState } from "@/app/actions";
import { Notice, buttonClass } from "@/components/ui";
import { scoreOptions, type RoundPhase } from "@/lib/domain/results";

/** Resultado desde el lado de quien mira: «ganaste 2-1», «perdiste 1-2», «empate 1-1» (solo en el suizo). */
function outcome(mine: number, theirs: number) {
  if (mine > theirs) return `ganaste ${mine}-${theirs}`;
  if (mine < theirs) return `perdiste ${mine}-${theirs}`;
  return `empate ${mine}-${theirs}`;
}

export function MatchActions({ matchId, status, bestOf, phase, reportedByMe, reported }: {
  matchId: string; status: string; bestOf: 1 | 3; phase: RoundPhase; reportedByMe: boolean;
  reported: { mine: number; theirs: number } | null;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const run = (fn: () => Promise<ActionState>) => start(async () => setState(await fn()));

  // En el suizo cabe el empate (0 puntos para los dos); en el top siempre hay ganador.
  const options = scoreOptions(bestOf, phase);

  return (
    <div className="mt-4 flex flex-col gap-3">
      {status === "disputed" && (
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle aria-hidden className="size-5 text-danger" /> Resultado en disputa: lo resolverá el admin.
        </p>
      )}

      {status === "reported" && reported && (
        reportedByMe ? (
          <p className="flex items-center gap-2 font-semibold">
            <Clock aria-hidden className="size-5 shrink-0 text-gold" />
            Reportaste: {outcome(reported.mine, reported.theirs)}. Falta que tu rival lo confirme.
          </p>
        ) : (
          <>
            <p className="font-semibold">Tu rival reportó: {outcome(reported.mine, reported.theirs)}. ¿Es correcto?</p>
            <div className="grid grid-cols-2 gap-2">
              <button className={buttonClass()} disabled={pending} onClick={() => run(() => confirmResult(matchId))}>
                Sí, confirmar
              </button>
              <button className={buttonClass("danger")} disabled={pending} onClick={() => run(() => disputeResult(matchId))}>
                No, disputar
              </button>
            </div>
          </>
        )
      )}

      {(status === "pending" || (status === "reported" && reportedByMe)) && (
        <fieldset disabled={pending} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-mute">
            {status === "pending" ? "Reporta el resultado. Tus juegos van primero:" : "¿Te equivocaste? Corrígelo:"}
            {phase === "swiss" && " El empate no da puntos."}
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {options.map(([a, b]) => (
              <button key={`${a}-${b}`}
                aria-label={`Reportar: ${outcome(a, b)}`}
                className="min-h-14 rounded-lg border border-line bg-card font-display text-xl font-bold tabular-nums hover:border-brand disabled:opacity-50"
                onClick={() => run(() => reportResult(matchId, a, b))}>
                {a}-{b}
                {a === b && <span className="block font-sans text-xs font-medium text-mute">empate</span>}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <Notice state={state} />
    </div>
  );
}
