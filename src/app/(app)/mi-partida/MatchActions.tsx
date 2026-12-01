"use client";

import { useState, useTransition } from "react";
import { confirmResult, disputeResult, reportResult, type ActionState } from "@/app/actions";
import { buttonClass } from "@/components/ui";

export function MatchActions({ matchId, status, bestOf, allowDraw, reportedByMe, reported }: {
  matchId: string; status: string; bestOf: 1 | 3; allowDraw: boolean; reportedByMe: boolean;
  reported: { mine: number; theirs: number } | null;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const run = (fn: () => Promise<ActionState>) => start(async () => setState(await fn()));

  const options: [number, number][] = bestOf === 3
    ? [[2, 0], [2, 1], [1, 2], [0, 2], ...(allowDraw ? [[1, 1] as [number, number]] : [])]
    : [[1, 0], [0, 1], ...(allowDraw ? [[0, 0] as [number, number]] : [])];

  return (
    <div className="mt-4 flex flex-col gap-3">
      {status === "disputed" && <p className="font-semibold">⚠️ Resultado en disputa: lo resolverá el admin.</p>}

      {status === "reported" && reported && (
        reportedByMe ? (
          <p className="font-semibold">Reportaste {reported.mine}-{reported.theirs}. Esperando a que tu rival confirme.</p>
        ) : (
          <>
            <p className="font-semibold">Tu rival reportó: tú {reported.mine} - {reported.theirs} él/ella.</p>
            <div className="grid grid-cols-2 gap-2">
              <button className={buttonClass} disabled={pending} onClick={() => run(() => confirmResult(matchId))}>
                Confirmar
              </button>
              <button className={`${buttonClass} bg-red-600!`} disabled={pending} onClick={() => run(() => disputeResult(matchId))}>
                No es correcto
              </button>
            </div>
          </>
        )
      )}

      {(status === "pending" || (status === "reported" && reportedByMe)) && (
        <>
          <p className="text-sm text-mute">{status === "pending" ? "Reporta el resultado (tus juegos primero):" : "¿Te equivocaste? Corrígelo:"}</p>
          <div className="grid grid-cols-3 gap-2">
            {options.map(([a, b]) => (
              <button key={`${a}-${b}`} disabled={pending}
                className="min-h-14 rounded-lg border border-line bg-card font-display text-xl font-bold tabular-nums"
                onClick={() => run(() => reportResult(matchId, a, b))}>
                {a}-{b}
              </button>
            ))}
          </div>
        </>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
    </div>
  );
}
