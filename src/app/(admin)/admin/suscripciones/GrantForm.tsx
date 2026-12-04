"use client";

import { useActionState, useState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { grantSubscription } from "./actions";

const DURATIONS = [["1", "1 mes"], ["3", "3 meses"], ["6", "6 meses"], ["12", "1 año"], ["fecha", "Hasta una fecha"]];

/** Activar o renovar un plan desde la ficha del usuario (RF-145). */
export function GrantForm({ userId, plans, current }: {
  userId: string;
  plans: { key: string; name: string; price_text: string | null }[];
  current: string;
}) {
  const [state, action, pending] = useActionState(grantSubscription.bind(null, userId), undefined);
  const [duration, setDuration] = useState("1");
  const renewing = plans.some((p) => p.key === current);

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-4 rounded-xl border border-line p-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Plan</legend>
        {plans.map((p) => (
          <label key={p.key} className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="radio" name="plan" value={p.key} defaultChecked={p.key === (renewing ? current : plans[0]?.key)} className="size-4" />
            <span className="flex-1 font-semibold">{p.name}</span>
            {p.price_text && <span className="text-sm text-mute">{p.price_text}</span>}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Duración
          <select name="duration" value={duration} onChange={(e) => setDuration(e.target.value)} className={inputClass}>
            {DURATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-mute">Si ya tiene ese plan en vigor, se suma al final.</span>
        </label>
        {duration === "fecha" && (
          <label className="text-sm font-semibold">
            Fecha de fin
            <input name="until" type="date" required className={inputClass} />
          </label>
        )}
        <label className="text-sm font-semibold">
          Importe pagado <span className="font-normal text-mute">(opcional)</span>
          <input name="amount" inputMode="decimal" placeholder="3" className={inputClass} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Nota <span className="font-normal text-mute">(opcional, solo la ve el Admin)</span>
          <input name="note" maxLength={300} placeholder="Pago móvil del 4 de diciembre" className={inputClass} />
        </label>
      </div>
      <button className={`${buttonClass("primary")} self-start`} disabled={pending}>
        {pending ? "Guardando…" : renewing ? "Renovar o cambiar plan" : "Activar plan"}
      </button>
      <Notice state={state} />
    </form>
  );
}
