"use client";

import { useActionState } from "react";
import { createTournament } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { keepValues } from "@/components/forms";

export function CreateTournamentForm({ formats }: { formats: string[] }) {
  const [state, action, pending] = useActionState(createTournament, undefined);
  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">Nombre
        <input name="name" required placeholder="Torneo de diciembre" className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Empieza
          <input name="starts_at" type="datetime-local" required className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Inscripción hasta
          <input name="registration_deadline" type="datetime-local" required className={inputClass} />
        </label>
      </div>
      <label className="text-sm font-semibold">Lugar
        <input name="location" placeholder="Casa de Rodri" className={inputClass} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="col-span-3 text-sm font-semibold sm:col-span-1">Formato
          <select name="game_format" className={inputClass}>
            {formats.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Partidas
          <select name="best_of" defaultValue="3" className={inputClass}>
            <option value="3">Bo3</option>
            <option value="1">Bo1</option>
          </select>
        </label>
        <label className="text-sm font-semibold">Cupo
          <input name="capacity" type="number" min={4} max={64} defaultValue={12} required className={inputClass} />
        </label>
      </div>
      <label className="text-sm font-semibold">Descripción o reglas
        <textarea name="description" rows={3} className={`${inputClass} py-2`} />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <input name="publish" type="checkbox" defaultChecked className="size-5" /> Publicar ya (abre las reservas)
      </label>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Creando…" : "Crear torneo"}</button>
      <p className="text-xs text-mute">Las rondas suizas y el top se proponen al cerrar las inscripciones, según los inscritos.</p>
    </form>
  );
}
