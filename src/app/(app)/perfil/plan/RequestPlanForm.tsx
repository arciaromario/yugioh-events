"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { requestPlan } from "./actions";

const MONTHS: [number, string][] = [[1, "1 mes"], [3, "3 meses"], [6, "6 meses"], [12, "1 año"]];

/** Pedir un plan o renovar el actual (RF-161). Lo aprueba el administrador. */
export function RequestPlanForm({ plans, current }: {
  plans: { key: string; name: string; price_text: string | null }[];
  current: string;
}) {
  const [state, action, pending] = useActionState(requestPlan, undefined);
  const initial = plans.some((p) => p.key === current) ? current : plans[0]?.key;

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Plan</legend>
        {plans.map((p) => (
          <label key={p.key} className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="radio" name="plan" value={p.key} defaultChecked={p.key === initial} className="size-4" />
            <span className="flex-1 font-semibold">{p.name}{p.key === current && <span className="font-normal text-mute"> · renovar</span>}</span>
            {p.price_text && <span className="text-sm text-mute">{p.price_text}</span>}
          </label>
        ))}
      </fieldset>
      <label className="text-sm font-semibold">
        Duración
        <select name="months" defaultValue="1" className={inputClass}>
          {MONTHS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Mensaje para el administrador <span className="font-normal text-mute">(opcional)</span>
        <input name="note" maxLength={300} placeholder="Ya te hice el pago móvil" className={inputClass} />
      </label>
      <button className={`${buttonClass("primary")} self-start`} disabled={pending}>{pending ? "Enviando…" : "Enviar solicitud"}</button>
      <Notice state={state} />
    </form>
  );
}
