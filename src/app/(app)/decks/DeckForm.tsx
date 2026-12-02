"use client";

import { useActionState } from "react";
import type { ActionState } from "@/app/actions";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { CoverPicker, type CoverCard } from "./CoverPicker";

/** Portada, nombre y descripción de un deck, para crearlo o editarlo. */
export function DeckForm({ action, initial, cta, cover, archetypes }: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  initial?: { name: string; description: string | null };
  cta: string;
  cover: CoverCard | null;
  archetypes: string[];
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form onSubmit={keepValues(run)} className="flex flex-col gap-4">
      <CoverPicker initial={cover} archetypes={archetypes} />
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Nombre
        <input name="name" required maxLength={40} defaultValue={initial?.name} placeholder="Por ejemplo, Mago Oscuro" autoComplete="off" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        <span>Descripción <span className="font-normal text-mute">(opcional)</span></span>
        <textarea
          name="description"
          maxLength={500}
          rows={3}
          defaultValue={initial?.description ?? ""}
          placeholder="Cómo se juega, qué busca, contra qué va bien…"
          className={`${inputClass} py-2`}
        />
      </label>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Guardando…" : cta}</button>
    </form>
  );
}
