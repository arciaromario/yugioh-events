"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import type { Feature, Plan } from "@/lib/plans";
import { updatePlan, updateSubscriptionSettings } from "../actions";

/** Un plan y sus ventajas (RF-142, RF-143). En los límites, vacío es «sin límite». */
export function PlanForm({ plan, features }: { plan: Plan; features: Feature[] }) {
  const [state, action, pending] = useActionState(updatePlan.bind(null, plan.key), undefined);
  const flags = features.filter((f) => f.kind === "flag").map((f) => f.key);
  const id = `plan-${plan.key}`;

  return (
    <form onSubmit={keepValues(action)} aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border border-line p-4">
      <h2 id={id} className="font-display text-xl font-bold">{plan.name}</h2>
      <input type="hidden" name="flags" value={flags.join(",")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Nombre
          <input name="name" required minLength={2} maxLength={40} defaultValue={plan.name} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Precio <span className="font-normal text-mute">(solo informativo)</span>
          <input name="price" maxLength={40} defaultValue={plan.price_text ?? ""} placeholder="3 $ al mes" className={inputClass} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Descripción
          <input name="description" maxLength={300} defaultValue={plan.description ?? ""} className={inputClass} />
        </label>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">Ventajas</legend>
        {features.map((f) => f.kind === "flag" ? (
          <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" name={`flag:${f.key}`} defaultChecked={(plan.values[f.key] ?? 0) > 0} className="size-5" />
            {f.name}
          </label>
        ) : (
          <label key={f.key} className="text-sm font-semibold">
            {f.name}
            <input name={`f:${f.key}`} type="number" inputMode="numeric" min={0} max={100000}
              defaultValue={f.key in plan.values ? plan.values[f.key] ?? "" : 0}
              placeholder="Sin límite" className={`${inputClass} max-w-40`} />
          </label>
        ))}
        <p className="text-xs text-mute">En los números, 0 es que no lo tiene y vacío, sin límite.</p>
      </fieldset>
      <button className={`${buttonClass("primary")} self-start`} disabled={pending}>{pending ? "Guardando…" : `Guardar ${plan.name}`}</button>
      <Notice state={state} />
    </form>
  );
}

/** Días de gracia y el texto «Cómo pagar» que ven los jugadores en la web (RF-148, RF-157). */
export function SubscriptionSettingsForm({ grace, instructions }: { grace: number; instructions: string }) {
  const [state, action, pending] = useActionState(updateSubscriptionSettings, undefined);
  return (
    <form onSubmit={keepValues(action)} aria-labelledby="sec-cobro" className="flex flex-col gap-4 rounded-xl border border-line p-4">
      <h2 id="sec-cobro" className="font-display text-xl font-bold">Cobro y vencimiento</h2>
      <label className="text-sm font-semibold">
        Cómo pagar
        <textarea name="instructions" rows={3} maxLength={500} required defaultValue={instructions} className={inputClass} />
        <span className="mt-1 block text-xs font-normal text-mute">Sale en la pestaña Plan del perfil, solo en la web: la app Android no puede mostrar cómo pagar por fuera de Google Play.</span>
      </label>
      <label className="text-sm font-semibold">
        Días de gracia
        <input name="grace" type="number" inputMode="numeric" min={0} max={30} required defaultValue={grace} className={`${inputClass} max-w-40`} />
        <span className="mt-1 block text-xs font-normal text-mute">Tras la fecha de fin conserva las ventajas estos días.</span>
      </label>
      <button className={`${buttonClass("primary")} self-start`} disabled={pending}>{pending ? "Guardando…" : "Guardar"}</button>
      <Notice state={state} />
    </form>
  );
}
