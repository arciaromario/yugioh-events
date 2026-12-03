"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { saveSeason } from "./actions";

/** Crear una temporada o editar su nombre y fechas (RF-38, RF-76). */
export function SeasonForm({ id = null, values, submitLabel, onCancel }: {
  id?: string | null;
  values: { name: string; starts: string; ends: string };
  submitLabel: string;
  onCancel?: () => void;
}) {
  const [state, action, pending] = useActionState(saveSeason.bind(null, id), undefined);
  const key = id ?? "nueva";
  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">Nombre
        <input name="name" required maxLength={40} defaultValue={values.name} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold" htmlFor={`starts-${key}`}>Empieza
          <input id={`starts-${key}`} name="starts_on" type="date" required defaultValue={values.starts} className={inputClass} />
        </label>
        <label className="text-sm font-semibold" htmlFor={`ends-${key}`}>Termina
          <input id={`ends-${key}`} name="ends_on" type="date" required defaultValue={values.ends} className={inputClass} />
        </label>
      </div>
      <Notice state={state} />
      <div className="flex flex-wrap gap-2">
        <button className={buttonClass()} disabled={pending}>{pending ? "Guardando…" : submitLabel}</button>
        {onCancel && <button type="button" className={buttonClass("secondary")} onClick={onCancel}>Cerrar</button>}
      </div>
    </form>
  );
}
