"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import type { Tournament } from "@/lib/types";

/** ISO → valor para <input type="datetime-local"> en la zona horaria del navegador. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Formulario de torneo, para crear (RF-10, RF-66) y editar (RF-11).
 * Las fechas se convierten a ISO en el navegador, así la hora es la que ve el organizador
 * y no la del servidor (Vercel usa UTC). No vacía los campos al fallar.
 */
export function TournamentForm({ formats, tournament, action: serverAction, submitLabel, maxCapacity = 64 }: {
  formats: string[];
  tournament?: Tournament;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel: string;
  /** Cupo máximo: 64, o el límite de los organizadores (RF-70). */
  maxCapacity?: number;
}) {
  const [state, action, pending] = useActionState(serverAction, undefined);
  const starts = useRef<HTMLInputElement>(null);
  const deadline = useRef<HTMLInputElement>(null);

  // Las fechas guardadas se rellenan tras montar el componente, para usar la zona del navegador.
  useEffect(() => {
    if (tournament && starts.current && deadline.current) {
      starts.current.value = toLocalInput(tournament.starts_at);
      deadline.current.value = toLocalInput(tournament.registration_deadline);
    }
  }, [tournament]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    for (const key of ["starts_at", "registration_deadline"]) {
      const v = String(data.get(key) ?? "");
      if (v) data.set(key, new Date(v).toISOString());
    }
    startTransition(() => action(data));
  }

  const formatOptions = tournament && !formats.includes(tournament.game_format) ? [tournament.game_format, ...formats] : formats;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">Nombre
        <input name="name" required defaultValue={tournament?.name} placeholder="Torneo de diciembre" className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Empieza
          <input ref={starts} name="starts_at" type="datetime-local" required className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Inscripción hasta
          <input ref={deadline} name="registration_deadline" type="datetime-local" required className={inputClass} />
        </label>
      </div>
      <label className="text-sm font-semibold">Lugar
        <input name="location" defaultValue={tournament?.location ?? ""} placeholder="Casa de Rodri" className={inputClass} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="col-span-3 text-sm font-semibold sm:col-span-1">Formato
          <select name="game_format" defaultValue={tournament?.game_format} className={inputClass}>
            {formatOptions.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Partidas
          <select name="best_of" defaultValue={String(tournament?.best_of ?? 3)} className={inputClass}>
            <option value="3">Bo3</option>
            <option value="1">Bo1</option>
          </select>
        </label>
        <label className="text-sm font-semibold">Cupo
          <input name="capacity" type="number" min={4} max={Math.max(maxCapacity, tournament?.capacity ?? 4)} defaultValue={tournament?.capacity ?? Math.min(12, maxCapacity)} required className={inputClass} />
        </label>
      </div>
      <label className="text-sm font-semibold">Descripción o reglas
        <textarea name="description" rows={3} defaultValue={tournament?.description ?? ""} className={`${inputClass} py-2`} />
      </label>
      {!tournament && (
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input name="publish" type="checkbox" defaultChecked className="size-5" /> Publicar ya (abre las reservas)
        </label>
      )}
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Guardando…" : submitLabel}</button>
      {!tournament && <p className="text-xs text-mute">Las rondas suizas y el top se proponen al cerrar las inscripciones, según los inscritos.</p>}
    </form>
  );
}
