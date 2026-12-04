"use client";

import { Layers } from "lucide-react";
import { useId, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, inputClass } from "@/components/ui";

/**
 * Elegir con qué deck juegas (RF-95): se guarda al cambiar, sin botón. Lo usan el
 * duelo y la inscripción al torneo.
 */
export function DeckPicker({ label, hint, decks, current, save }: {
  label: string;
  hint?: string;
  decks: { id: string; name: string }[];
  current: string | null;
  save: (deckId: string | null) => Promise<ActionState>;
}) {
  const id = useId();
  const [value, setValue] = useState(current ?? "");
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();

  const change = (v: string) => {
    const before = value;
    setValue(v);
    start(async () => {
      const r = await save(v || null);
      setState(r);
      if (r?.error) setValue(before);
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold">
        <Layers aria-hidden className="size-4 text-brand" /> {label}
      </label>
      <select id={id} value={value} disabled={pending} onChange={(e) => change(e.target.value)} className={inputClass} aria-describedby={hint ? `${id}-h` : undefined}>
        <option value="">Sin indicar</option>
        {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {hint && <p id={`${id}-h`} className="text-xs text-mute">{hint}</p>}
      <Notice state={state} />
    </div>
  );
}
