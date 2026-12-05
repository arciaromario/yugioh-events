"use client";

import { BadgePercent } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { activePromo, type Plan } from "@/lib/plans";
import { setPlanPromo } from "../actions";

/** ISO → valor de <input type="datetime-local"> en la zona del navegador. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Promoción de un plan (RF-165): texto destacado, precio rebajado y, si se quiere, desde y
 * hasta cuándo vale. Los jugadores la ven en su tarjeta con el precio normal tachado.
 * Las fechas se pasan a ISO en el navegador, para que la hora sea la que ve el Admin.
 */
export function PromoForm({ plan }: { plan: Plan }) {
  const [state, action, pending] = useActionState(setPlanPromo.bind(null, plan.key), undefined);
  const starts = useRef<HTMLInputElement>(null);
  const ends = useRef<HTMLInputElement>(null);
  const has = Boolean(plan.promo_label || plan.promo_price_text);
  const live = activePromo(plan);
  const id = `promo-${plan.key}`;

  useEffect(() => {
    if (starts.current) starts.current.value = plan.promo_starts_at ? toLocalInput(plan.promo_starts_at) : "";
    if (ends.current) ends.current.value = plan.promo_ends_at ? toLocalInput(plan.promo_ends_at) : "";
  }, [plan.promo_starts_at, plan.promo_ends_at]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === "remove") data.set("remove", "1");
    for (const k of ["starts_at", "ends_at"]) {
      const v = String(data.get(k) ?? "");
      data.set(k, v ? new Date(v).toISOString() : "");
    }
    startTransition(() => action(data));
  }

  const status = !has ? "Sin promoción."
    : live ? `Activa${plan.promo_ends_at ? ` hasta el ${formatDateTime(plan.promo_ends_at)}` : ", sin fecha de fin"}.`
    : plan.promo_starts_at && Date.parse(plan.promo_starts_at) > Date.now() ? `Programada: empieza el ${formatDateTime(plan.promo_starts_at)}.`
    : "Terminada: ya no la ven los jugadores.";

  return (
    <form onSubmit={onSubmit} aria-labelledby={id} className="flex flex-col gap-3 rounded-xl border border-dashed border-line p-4">
      <div>
        <h3 id={id} className="flex items-center gap-2 font-semibold">
          <BadgePercent aria-hidden className={`size-5 ${live ? "text-ok" : "text-mute"}`} /> Promoción de {plan.name}
        </h3>
        <p className="mt-0.5 text-sm text-mute">{status}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Texto destacado
          <input name="label" maxLength={40} defaultValue={plan.promo_label ?? ""} placeholder="Lanzamiento: -50 %" className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Precio en promoción
          <input name="price" maxLength={40} defaultValue={plan.promo_price_text ?? ""} placeholder="1,50 $ al mes" className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Desde <span className="font-normal text-mute">(opcional)</span>
          <input ref={starts} name="starts_at" type="datetime-local" className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Hasta <span className="font-normal text-mute">(opcional)</span>
          <input ref={ends} name="ends_at" type="datetime-local" className={inputClass} />
        </label>
      </div>
      <p className="text-xs text-mute">
        Sin fechas, vale desde ya y hasta que la quites. Cuando termina, deja de verse sola.
        {plan.price_text && ` El precio normal (${plan.price_text}) sale tachado al lado.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <button className={buttonClass("primary")} disabled={pending}>{pending ? "Guardando…" : has ? "Guardar promoción" : "Poner promoción"}</button>
        {has && <button value="remove" className={buttonClass("danger-outline")} disabled={pending}>Quitar promoción</button>}
      </div>
      <Notice state={state} />
    </form>
  );
}
