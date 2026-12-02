"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { addPlayer } from "./actions";

/** El admin inscribe a un jugador a mano (RF-13). */
export function AddPlayer({ id, candidates }: { id: string; candidates: { id: string; alias: string }[] }) {
  const [player, setPlayer] = useState("");
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  if (candidates.length === 0) return null;

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => { e.preventDefault(); if (player) start(async () => { const r = await addPlayer(id, player); setState(r); if (!r?.error) setPlayer(""); }); }}
    >
      <label htmlFor="add-player" className="text-sm font-semibold">Inscribir a un jugador</label>
      <div className="flex gap-2">
        <select id="add-player" value={player} onChange={(e) => setPlayer(e.target.value)} className={inputClass}>
          <option value="">Elige un jugador…</option>
          {candidates.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
        </select>
        <button className={`${buttonClass("secondary")} shrink-0`} disabled={!player || pending}>{pending ? "…" : "Inscribir"}</button>
      </div>
      <Notice state={state} />
    </form>
  );
}
