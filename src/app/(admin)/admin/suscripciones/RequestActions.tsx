"use client";

import { Check, X } from "lucide-react";
import { useActionState, useState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import type { ActionState } from "@/app/actions";
import { resolvePlanRequest } from "./actions";
import { useReportResolved } from "./ResolvedNotice";

/** Aprobar (con el importe cobrado) o rechazar (con motivo) una solicitud de plan (RF-162). */
export function RequestActions({ id, alias, replaces }: { id: string; alias: string; replaces: string | null }) {
  const [mode, setMode] = useState<"approve" | "reject" | null>(null);
  const report = useReportResolved();
  // La solicitud resuelta sale de la lista en la misma respuesta: el aviso se pasa arriba.
  const resolve = (approve: boolean) => async (prev: ActionState, form: FormData) => {
    const r = await resolvePlanRequest(id, approve, prev, form);
    if (r?.ok) report(r.ok);
    return r;
  };
  const [approveState, approve, approving] = useActionState(resolve(true), undefined);
  const [rejectState, reject, rejecting] = useActionState(resolve(false), undefined);
  const small = "min-h-11 px-3 text-sm";

  if (approveState?.ok || rejectState?.ok) return null;

  if (mode === "approve") {
    return (
      <form onSubmit={keepValues(approve)} className="flex flex-col gap-3 rounded-lg border border-line p-3">
        {replaces && <p className="text-sm">Sustituye a su plan {replaces} desde hoy.</p>}
        <label className="text-sm font-semibold">
          Importe cobrado <span className="font-normal text-mute">(opcional)</span>
          <input name="amount" inputMode="decimal" className={`${inputClass} max-w-40`} />
        </label>
        <label className="text-sm font-semibold">
          Nota <span className="font-normal text-mute">(opcional, solo la ve el Admin)</span>
          <input name="note" maxLength={300} className={inputClass} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("primary")} ${small}`} disabled={approving}>{approving ? "Activando…" : `Activar a ${alias}`}</button>
          <button type="button" className={`${buttonClass("secondary")} ${small}`} onClick={() => setMode(null)}>Cancelar</button>
        </div>
        <Notice state={approveState} />
      </form>
    );
  }
  if (mode === "reject") {
    return (
      <form onSubmit={keepValues(reject)} className="flex flex-col gap-3 rounded-lg border border-danger/40 p-3">
        <label className="text-sm font-semibold">
          Motivo <span className="font-normal text-mute">(lo verá {alias})</span>
          <input name="note" maxLength={300} placeholder="Aún no me ha llegado el pago" className={inputClass} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("danger")} ${small}`} disabled={rejecting}>{rejecting ? "Rechazando…" : "Rechazar solicitud"}</button>
          <button type="button" className={`${buttonClass("secondary")} ${small}`} onClick={() => setMode(null)}>Cancelar</button>
        </div>
        <Notice state={rejectState} />
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={`${buttonClass("primary")} ${small}`} onClick={() => setMode("approve")}>
        <Check aria-hidden className="size-4" /> Aprobar
      </button>
      <button type="button" className={`${buttonClass("secondary")} ${small}`} onClick={() => setMode("reject")}>
        <X aria-hidden className="size-4" /> Rechazar
      </button>
    </div>
  );
}
