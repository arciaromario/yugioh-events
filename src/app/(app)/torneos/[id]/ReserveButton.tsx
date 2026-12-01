"use client";

import { useState, useTransition } from "react";
import { releaseSpot, reserveSpot, type ActionState } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";

export function ReserveButton({ tournamentId, open, mine, spotsLeft }: {
  tournamentId: string; open: boolean; mine?: "confirmed" | "waitlist"; spotsLeft: number;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const [deck, setDeck] = useState("");

  if (!open && !mine) return null;
  return (
    <div className="flex flex-col gap-2">
      {mine ? (
        <>
          <p className="font-semibold">
            {mine === "confirmed" ? "✅ Tienes tu puesto reservado" : "⏳ Estás en lista de espera"}
          </p>
          {open && (
            <button className={`${buttonClass} bg-transparent! text-brand! border border-line`} disabled={pending}
              onClick={() => start(async () => setState(await releaseSpot(tournamentId)))}>
              Liberar mi puesto
            </button>
          )}
        </>
      ) : (
        <>
          <input className={inputClass} placeholder="Deck que vas a usar (opcional)" value={deck}
            onChange={(e) => setDeck(e.target.value)} maxLength={60} />
          <button className={buttonClass} disabled={pending}
            onClick={() => start(async () => setState(await reserveSpot(tournamentId, deck.trim() || null)))}>
            {spotsLeft > 0 ? `Reservar mi puesto · quedan ${spotsLeft}` : "Apuntarme a la lista de espera"}
          </button>
        </>
      )}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
    </div>
  );
}
