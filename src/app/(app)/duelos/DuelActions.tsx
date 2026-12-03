"use client";

import { AlertTriangle, Check, Clock, Gamepad2, Swords, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { ActionButton } from "@/components/ActionButton";
import { Notice, buttonClass } from "@/components/ui";
import { outcome, scoreOptions, type DuelPhase } from "@/lib/domain/duels";
import {
  acceptOpenChallenge, adminResolveDuel, adminVoidDuel, cancelChallenge, confirmDuel, disputeDuel, rematch, reportDuel, respondChallenge,
} from "./actions";

function useRun() {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const run = (fn: () => Promise<ActionState>) => start(async () => setState(await fn()));
  return { pending, state, run };
}

const SCORE_BUTTON =
  "min-h-14 rounded-lg border border-line bg-card font-display text-xl font-bold tabular-nums hover:border-brand disabled:opacity-50";

/** Aceptar o rechazar un reto recibido (RF-80). */
export function RespondButtons({ challengeId }: { challengeId: string }) {
  const { pending, state, run } = useRun();
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <button className={buttonClass()} disabled={pending} onClick={() => run(() => respondChallenge(challengeId, true))}>
          <Check aria-hidden className="size-4" /> Aceptar
        </button>
        <button className={buttonClass("secondary")} disabled={pending} onClick={() => run(() => respondChallenge(challengeId, false))}>
          <X aria-hidden className="size-4" /> Rechazar
        </button>
      </div>
      <Notice state={state} />
    </div>
  );
}

/** Aceptar un reto abierto (RF-85): el primero que lo acepta juega. */
export function AcceptOpenButton({ challengeId, fits, range }: { challengeId: string; fits: boolean; range: string }) {
  const { pending, state, run } = useRun();
  if (!fits) return <p className="text-sm text-mute">Tu Elo no entra en la franja de este reto ({range}).</p>;
  return (
    <div className="flex flex-col gap-2">
      <button className={buttonClass()} disabled={pending} onClick={() => run(() => acceptOpenChallenge(challengeId))}>
        <Swords aria-hidden className="size-4" /> {pending ? "Aceptando…" : "Aceptar el reto"}
      </button>
      <Notice state={state} />
    </div>
  );
}

/** Marcador para reportar, con los juegos de quien reporta primero. */
function ScorePicker({ bestOf, legend, onPick, disabled }: {
  bestOf: 1 | 3; legend: string; onPick: (a: number, b: number) => void; disabled: boolean;
}) {
  const options = scoreOptions(bestOf);
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className="mb-2 text-sm text-mute">{legend}</legend>
      <div className={`grid gap-2 ${options.length === 4 ? "grid-cols-4" : "grid-cols-2"}`}>
        {options.map(([a, b]) => (
          <button key={`${a}-${b}`} type="button" aria-label={`Reportar: ${outcome(a, b)}`} className={SCORE_BUTTON}
            onClick={() => onPick(a, b)}>
            {a}-{b}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Acciones del duelo según su fase, para uno de sus dos jugadores. */
export function DuelActions({ challengeId, matchId, phase, bestOf, rival, reported, openFits, openRange }: {
  challengeId: string;
  matchId: string | null;
  phase: DuelPhase;
  bestOf: 1 | 3;
  /** null en un reto abierto sin rival. */
  rival: string | null;
  /** Marcador reportado, desde quien mira. */
  reported: { mine: number; theirs: number } | null;
  /** Solo en un reto abierto ajeno: si quien mira entra en la franja de Elo. */
  openFits?: boolean;
  openRange?: string;
}) {
  const { pending, state, run } = useRun();

  if (phase === "received") return <RespondButtons challengeId={challengeId} />;
  if (phase === "open") return <AcceptOpenButton challengeId={challengeId} fits={openFits ?? false} range={openRange ?? ""} />;

  if (phase === "sent") {
    return (
      <ActionButton label="Retirar el reto" icon="cancel" variant="danger-outline" action={() => cancelChallenge(challengeId)}
        confirm={{ text: rival ? `${rival} ya no podrá aceptarlo.` : "Nadie podrá aceptarlo.", cta: "Sí, retirar" }} />
    );
  }

  if (phase === "done") {
    return <ActionButton label={`Revancha contra ${rival}`} icon="shuffle" variant="primary" pendingLabel="Enviando reto…" action={() => rematch(challengeId)} />;
  }

  if (!matchId) return null;

  return (
    <div className="flex flex-col gap-4">
      {phase === "disputed" && (
        <p className="flex items-start gap-2 font-semibold">
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" /> Resultado en disputa: lo decidirá un admin.
        </p>
      )}

      {phase === "to_confirm" && reported && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">{rival} dice que {outcome(reported.mine, reported.theirs)}. ¿Es correcto?</p>
          <div className="grid grid-cols-2 gap-2">
            <button className={buttonClass()} disabled={pending} onClick={() => run(() => confirmDuel(challengeId, matchId))}>
              <Check aria-hidden className="size-4" /> Sí, confirmar
            </button>
            <button className={buttonClass("danger")} disabled={pending} onClick={() => run(() => disputeDuel(challengeId, matchId))}>
              No, disputar
            </button>
          </div>
        </div>
      )}

      {phase === "waiting" && reported && (
        <p className="flex items-start gap-2 font-semibold">
          <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-gold" />
          Reportaste que {outcome(reported.mine, reported.theirs)}. Falta que {rival} lo confirme.
        </p>
      )}

      {phase === "to_report" && (
        <div className="flex flex-col gap-2">
          <Link href={`/duelos/${challengeId}/jugar`} className={buttonClass()}>
            <Gamepad2 aria-hidden className="size-5" /> Jugar con el gestor
          </Link>
          <p className="text-sm text-mute">Lleva los LP, la moneda, el dado y el tiempo en la app. Es opcional: si ya habéis jugado, pon el resultado abajo.</p>
        </div>
      )}

      {(phase === "to_report" || phase === "waiting") && (
        <ScorePicker bestOf={bestOf} disabled={pending}
          legend={phase === "to_report" ? "Poner resultado. Tus juegos van primero:" : "¿Te equivocaste? Corrígelo:"}
          onPick={(a, b) => run(() => reportDuel(challengeId, matchId, a, b))} />
      )}

      <Notice state={state} />

      {phase === "to_report" && (
        <ActionButton label="Anular el duelo" icon="cancel" variant="danger-outline" action={() => cancelChallenge(challengeId)}
          confirm={{ text: "Si no llegasteis a jugar, el duelo se anula y no cuenta para nada.", cta: "Sí, anular" }} />
      )}
    </div>
  );
}

/** Panel del admin para cerrar un duelo atascado o en disputa (no puede decidir el suyo). */
export function AdminDuelPanel({ challengeId, matchId, bestOf, p1, p2 }: {
  challengeId: string; matchId: string; bestOf: 1 | 3; p1: string; p2: string;
}) {
  const { pending, state, run } = useRun();
  const [score, setScore] = useState<[number, number] | null>(null);
  return (
    <section aria-labelledby="sec-admin" className="flex flex-col gap-3 rounded-xl border border-line p-4">
      <h2 id="sec-admin" className="flex items-center gap-2 font-display text-lg font-bold">
        <Swords aria-hidden className="size-5 text-brand" /> Decidir como admin
      </h2>
      <p className="-mt-1 text-sm text-mute">Juegos de {p1} primero, luego los de {p2}.</p>
      <div className={`grid gap-2 ${bestOf === 3 ? "grid-cols-4" : "grid-cols-2"}`} role="radiogroup" aria-label="Resultado final">
        {scoreOptions(bestOf).map(([a, b]) => {
          const on = score?.[0] === a && score?.[1] === b;
          return (
            <button key={`${a}-${b}`} type="button" role="radio" aria-checked={on}
              aria-label={`${p1} ${a}, ${p2} ${b}`}
              className={`${SCORE_BUTTON} ${on ? "border-brand bg-brand-solid text-on-brand hover:border-brand" : ""}`}
              onClick={() => setScore([a, b])}>
              {a}-{b}
            </button>
          );
        })}
      </div>
      <button className={buttonClass()} disabled={pending || !score}
        onClick={() => score && run(() => adminResolveDuel(challengeId, matchId, score[0], score[1]))}>
        <Check aria-hidden className="size-4" /> Cerrar con este resultado
      </button>
      <Notice state={state} />
      <ActionButton label="Anular el duelo" icon="cancel" variant="danger-outline" action={() => adminVoidDuel(challengeId, matchId)}
        confirm={{ text: "El duelo se borra y no cuenta para nada. Úsalo si no llegó a jugarse.", cta: "Sí, anular" }} />
    </section>
  );
}
