"use client";

import { Check, PencilLine } from "lucide-react";
import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass } from "@/components/ui";
import { scoreOptions, type RoundPhase } from "@/lib/domain/results";
import { adminSetResult, correctResult } from "./actions";

const small = "min-h-11 px-3 text-sm";

/**
 * Control del admin sobre el resultado de una partida.
 * Partida abierta: con un resultado reportado ofrece validarlo con un toque; si no,
 * o si está en disputa, el admin elige el marcador y lo confirma.
 * Partida confirmada (`status="confirmed"`): «Corregir», que recalcula el Elo.
 */
export function AdminResult({ tournamentId, matchId, p1, p2, status, reported, bestOf, phase, onSave }: {
  tournamentId: string;
  matchId: string;
  p1: string;
  p2: string;
  status: "pending" | "reported" | "disputed" | "confirmed";
  reported: [number, number] | null;
  bestOf: 1 | 3;
  /** En el suizo cabe el empate (0 puntos); en el top, no. */
  phase: RoundPhase;
  /** Guardado propio (la gestión sin conexión lo guarda en el teléfono). */
  onSave?: (p1Games: number, p2Games: number) => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<[number, number] | null>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();

  const options = scoreOptions(bestOf, phase);

  const save = (score: [number, number]) =>
    start(async () => {
      const res = onSave ? await onSave(score[0], score[1]) : status === "confirmed"
        ? await correctResult(tournamentId, matchId, score[0], score[1])
        : await adminSetResult(tournamentId, matchId, score[0], score[1]);
      setState(res);
      if (!res?.error) { setOpen(false); setChoice(null); }
    });

  const describe = ([a, b]: [number, number]) =>
    a > b ? `gana ${p1} ${a}-${b}` : a < b ? `gana ${p2} ${b}-${a}` : `empate ${a}-${b}, sin puntos`;

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap justify-end gap-2">
          {status === "reported" && reported && (
            <button className={`${buttonClass()} ${small}`} disabled={pending} onClick={() => save(reported)}>
              <Check aria-hidden className="size-4" /> {pending ? "Confirmando…" : `Validar ${reported[0]}-${reported[1]}`}
            </button>
          )}
          <button className={`${buttonClass("secondary")} ${small}`} disabled={pending}
            onClick={() => { setState(undefined); setChoice(status === "pending" || status === "confirmed" ? null : reported); setOpen(true); }}>
            <PencilLine aria-hidden className="size-4" />
            {status === "confirmed" ? "Corregir" : status === "reported" ? "Otro resultado" : status === "disputed" ? "Decidir resultado" : "Poner resultado"}
          </button>
        </div>
        <Notice state={state} />
      </div>
    );
  }

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-line bg-card p-3" disabled={pending}>
      <legend className="sr-only">Resultado de {p1} contra {p2}</legend>
      <p className="text-sm">
        Marcador de <b>{p1}</b> – <b>{p2}</b>
        {status === "disputed" && reported && <span className="text-mute"> (reportado {reported[0]}-{reported[1]}, en disputa)</span>}
      </p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {options.map((o) => {
          const selected = choice?.[0] === o[0] && choice?.[1] === o[1];
          return (
            <button key={o.join("-")} type="button" aria-pressed={selected} aria-label={describe(o)}
              onClick={() => setChoice(o)}
              className={`min-h-12 rounded-lg border font-display text-lg font-bold tabular-nums ${
                selected ? "border-brand bg-brand/10 text-brand" : "border-line bg-bg hover:border-brand"
              }`}>
              {o[0]}-{o[1]}
              {o[0] === o[1] && <span className="block font-sans text-xs font-medium text-mute">empate</span>}
            </button>
          );
        })}
      </div>
      {choice && (
        <p className="text-sm text-mute">
          {status === "confirmed" ? `Se corregirá a: ${describe(choice)}. El Elo y la clasificación se recalculan; los emparejamientos ya hechos no cambian.` : `Se confirmará: ${describe(choice)}.`}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${buttonClass()} ${small}`} disabled={!choice || pending} onClick={() => choice && save(choice)}>
          <Check aria-hidden className="size-4" /> {pending ? "Guardando…" : status === "confirmed" ? "Corregir resultado" : "Confirmar resultado"}
        </button>
        <button type="button" className={`${buttonClass("secondary")} ${small}`} onClick={() => setOpen(false)}>Cancelar</button>
      </div>
      <Notice state={state} />
    </fieldset>
  );
}
