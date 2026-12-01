"use client";

import { CheckCircle2, Clock } from "lucide-react";
import { useState, useTransition } from "react";
import { releaseSpot, reserveSpot, type ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";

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
          <p className="flex items-center gap-2 font-semibold">
            {mine === "confirmed" ? (
              <><CheckCircle2 aria-hidden className="size-5 text-ok" /> Tienes tu puesto reservado</>
            ) : (
              <><Clock aria-hidden className="size-5 text-gold" /> Estás en lista de espera</>
            )}
          </p>
          {open && (
            <button className={buttonClass("secondary")} disabled={pending}
              onClick={() => start(async () => setState(await releaseSpot(tournamentId)))}>
              {pending ? "Liberando…" : "Liberar mi puesto"}
            </button>
          )}
        </>
      ) : (
        <>
          <label className="text-sm font-semibold">
            Deck que vas a usar <span className="font-normal text-mute">(opcional)</span>
            <input className={inputClass} placeholder="Ej.: Snake-Eye" value={deck}
              onChange={(e) => setDeck(e.target.value)} maxLength={60} />
          </label>
          <button className={buttonClass()} disabled={pending}
            onClick={() => start(async () => setState(await reserveSpot(tournamentId, deck.trim() || null)))}>
            {pending ? "Reservando…" : spotsLeft > 0 ? `Reservar mi puesto · quedan ${spotsLeft}` : "Apuntarme a la lista de espera"}
          </button>
        </>
      )}
      <Notice state={state} />
    </div>
  );
}
