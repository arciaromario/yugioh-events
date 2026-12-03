"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import { buttonClass } from "@/components/ui";
import { deleteSeason } from "./actions";
import { SeasonForm } from "./SeasonForm";

/** Una temporada creada: sus fechas, editar (RF-76) y borrar. */
export function SeasonRow({ id, name, starts, ends, range }: { id: string; name: string; starts: string; ends: string; range: string }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="py-3">
        <SeasonForm id={id} values={{ name, starts, ends }} submitLabel="Guardar cambios" onCancel={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <span>
        <span className="block font-semibold">{name}</span>
        <span className="text-sm text-mute">{range}</span>
      </span>
      <span className="flex flex-wrap gap-2">
        <button className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`} onClick={() => setEditing(true)}>
          <Pencil aria-hidden className="size-4" /> Editar
        </button>
        <ActionButton small icon="trash" variant="danger-outline" label="Borrar"
          action={deleteSeason.bind(null, id)}
          confirm={{ text: `¿Borrar «${name}»? Su pestaña desaparece del ranking; las partidas y el Elo histórico no cambian.`, cta: "Borrar" }} />
      </span>
    </li>
  );
}
