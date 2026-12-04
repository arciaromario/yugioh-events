"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { PAYABLE_NOTIFICATIONS, PUSH_CATEGORIES } from "@/lib/notifications";
import type { Plan } from "@/lib/plans";
import { updateNotificationPlans } from "../actions";

/**
 * Avisos de pago (RF-155): el Admin elige, aviso por aviso, desde qué plan llega. Quien
 * no tiene ese plan no lo recibe ni en la campana ni en el móvil. Los de suscripciones y
 * los del Admin no aparecen: llegan siempre.
 */
export function NotificationPlansForm({ plans, rules }: { plans: Plan[]; rules: Record<string, string> }) {
  const [state, action, pending] = useActionState(updateNotificationPlans, undefined);
  // El plan más barato equivale a «todos», así que no se ofrece.
  const paid = plans.slice(1);
  const paidCount = Object.keys(rules).length;

  return (
    <form onSubmit={keepValues(action)} aria-labelledby="sec-avisos-pago" className="flex flex-col gap-4 rounded-xl border border-line p-4">
      <div>
        <h2 id="sec-avisos-pago" className="font-display text-xl font-bold">Avisos de pago</h2>
        <p className="mt-1 text-sm text-mute">
          Elige desde qué plan llega cada aviso. Quien tiene un plan inferior no lo recibe, ni en la campana ni en el móvil.
          {" "}{paidCount === 0 ? "Ahora todos los avisos son para todos." : paidCount === 1 ? "Ahora hay 1 aviso de pago." : `Ahora hay ${paidCount} avisos de pago.`}
        </p>
      </div>
      {PAYABLE_NOTIFICATIONS.map(({ category, items }) => (
        <fieldset key={category} className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">{PUSH_CATEGORIES.find((c) => c.key === category)?.label}</legend>
          {items.map(({ kind, label }) => (
            <label key={kind} className="flex flex-col gap-1 border-b border-line py-2 text-sm last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <span className="min-w-0">{label}</span>
              <select name={`n:${kind}`} defaultValue={rules[kind] ?? ""} className={`${inputClass} !mt-0 sm:w-56 sm:shrink-0`}>
                <option value="">Todos los planes</option>
                {paid.map((p) => <option key={p.key} value={p.key}>Desde {p.name}</option>)}
              </select>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="text-xs text-mute">Los avisos de tu plan (activado, vence, vencido, solicitudes) y los del Admin llegan siempre.</p>
      <button className={`${buttonClass("primary")} self-start`} disabled={pending}>{pending ? "Guardando…" : "Guardar avisos de pago"}</button>
      <Notice state={state} />
    </form>
  );
}
