"use client";

import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { createSeason } from "./actions";

/** Formulario para crear una temporada: nombre y fechas (RF-38). */
export function SeasonForm({ suggestion }: { suggestion: { name: string; starts: string; ends: string } }) {
  const [state, action, pending] = useActionState(createSeason, undefined);
  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">Nombre
        <input name="name" required maxLength={40} defaultValue={suggestion.name} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Empieza
          <input name="starts_on" type="date" required defaultValue={suggestion.starts} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Termina
          <input name="ends_on" type="date" required defaultValue={suggestion.ends} className={inputClass} />
        </label>
      </div>
      <Notice state={state} />
      <button className={`${buttonClass()} sm:self-start`} disabled={pending}>{pending ? "Creando…" : "Crear temporada"}</button>
    </form>
  );
}
