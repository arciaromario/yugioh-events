"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Notice, buttonClass, inputClass, linkClass } from "@/components/ui";
import { addCardToDeck } from "../../decks/actions";

/**
 * Añadir esta carta a uno de tus decks (RF-49). Va sola al Main o al Extra; el servidor
 * rechaza la cuarta copia. Sin decks, invita a crear uno.
 */
export function AddToDeck({ cardId, isExtra, decks }: { cardId: number; isExtra: boolean; decks: { id: string; name: string }[] }) {
  const [deckId, setDeckId] = useState(decks[0]?.id ?? "");
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ error?: string; ok?: string }>();

  if (decks.length === 0) {
    return (
      <Link href="/decks/nuevo" className={`${buttonClass("secondary")} self-start`}>
        <Plus aria-hidden className="size-4" /> Crear un deck para añadirla
      </Link>
    );
  }

  const deckName = decks.find((d) => d.id === deckId)?.name ?? "";
  const add = () => start(async () => {
    const res = await addCardToDeck(deckId, cardId);
    setState(res.error ? { error: res.error } : { ok: `Añadida al ${isExtra ? "Extra" : "Main"} de «${deckName}».` });
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        {decks.length > 1 && (
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold text-mute">
            Deck
            <select value={deckId} onChange={(e) => { setDeckId(e.target.value); setState(undefined); }} className={inputClass}>
              {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={add} disabled={pending} className={buttonClass()}>
          <Plus aria-hidden className="size-4" />
          {pending ? "Añadiendo…" : decks.length === 1 ? `Añadir a «${deckName}»` : "Añadir"}
        </button>
      </div>
      <Notice state={state} />
      {state?.ok && <Link href={`/decks/${deckId}`} className={`${linkClass} self-start`}>Ver el deck</Link>}
    </div>
  );
}
