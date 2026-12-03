"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { transferTournament } from "./actions";

/** Elegir el nuevo dueño de un torneo entre organizadores y admins (RF-74). */
export function TransferOwner({ id, name, ownerId, candidates }: {
  id: string; name: string; ownerId: string | null; candidates: { id: string; alias: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const options = candidates.filter((c) => c.id !== ownerId);

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`} onClick={() => { setState(undefined); setOpen(true); }}>
          Pasar propiedad
        </button>
        <Notice state={state} />
      </div>
    );
  }
  return (
    <form className="flex w-full flex-col gap-2 rounded-lg border border-line bg-card p-3"
      onSubmit={(e) => { e.preventDefault(); if (to) start(async () => { const r = await transferTournament(id, to); setState(r); if (!r?.error) setOpen(false); }); }}>
      <label className="text-sm font-semibold">Nuevo dueño de «{name}»
        <select value={to} onChange={(e) => setTo(e.target.value)} className={inputClass}>
          <option value="">Elige un organizador…</option>
          {options.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
        </select>
      </label>
      <p className="text-xs text-mute">El dueño anterior queda como co-organizador.</p>
      <div className="flex flex-wrap gap-2">
        <button className={`${buttonClass()} min-h-11 px-3 text-sm`} disabled={!to || pending}>{pending ? "Traspasando…" : "Traspasar"}</button>
        <button type="button" className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`} onClick={() => setOpen(false)}>Cancelar</button>
      </div>
      <Notice state={state} />
    </form>
  );
}
