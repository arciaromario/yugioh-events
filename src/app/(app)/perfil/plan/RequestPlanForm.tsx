"use client";

import { useActionState, useEffect, useRef } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { requestPlan } from "./actions";

const MONTHS: [number, string][] = [[1, "1 mes"], [3, "3 meses"], [6, "6 meses"], [12, "1 año"]];

/** Opción de radio con aspecto de tarjeta o chip: borde de marca al marcarla y foco visible. */
const OPTION = "flex min-h-11 cursor-pointer items-center rounded-lg border border-line has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand";

/**
 * Pedir un plan o renovar el actual (RF-161). Lo aprueba el administrador. `chosen` es el
 * plan que se eligió en su tarjeta: llega marcado y la pantalla baja hasta el formulario.
 */
export function RequestPlanForm({ plans, current, chosen }: {
  plans: { key: string; name: string; price_text: string | null }[];
  current: string;
  chosen?: string;
}) {
  const [state, action, pending] = useActionState(requestPlan, undefined);
  const picked = plans.find((p) => p.key === chosen)?.key;
  const initial = picked ?? (plans.some((p) => p.key === current) ? current : plans[0]?.key);
  const radio = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!picked) return;
    document.getElementById("pedir")?.scrollIntoView({ behavior: "smooth", block: "start" });
    radio.current?.focus({ preventScroll: true });
  }, [picked]);

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Plan</legend>
        {plans.map((p) => (
          <label key={p.key} className={`${OPTION} gap-3 px-3`}>
            <input ref={p.key === initial ? radio : undefined} type="radio" name="plan" value={p.key} defaultChecked={p.key === initial} className="size-4" />
            <span className="flex-1 font-semibold">{p.name}{p.key === current && <span className="font-normal text-mute"> · renovar</span>}</span>
            {p.price_text && <span className="text-sm text-mute">{p.price_text}</span>}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Duración</legend>
        <div className="grid grid-cols-4 gap-2">
          {MONTHS.map(([v, l]) => (
            <label key={v} className={`${OPTION} justify-center px-1 text-sm font-semibold`}>
              <input type="radio" name="months" value={v} defaultChecked={v === 1} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="text-sm font-semibold">
        Mensaje para el administrador <span className="font-normal text-mute">(opcional)</span>
        <input name="note" maxLength={300} placeholder="Ya te hice el pago móvil" className={inputClass} />
      </label>
      <button className={`${buttonClass("primary")} w-full`} disabled={pending}>{pending ? "Enviando…" : "Enviar solicitud"}</button>
      <Notice state={state} />
    </form>
  );
}
