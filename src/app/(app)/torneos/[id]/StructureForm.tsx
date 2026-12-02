"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { recommendFormat, type FormatRow } from "@/lib/domain/format";
import { setStructure } from "./actions";

/** Ajustar las rondas suizas y el top cut antes de empezar (RF-15). */
export function StructureForm({ id, players, rounds, top, table }: { id: string; players: number; rounds: number; top: number; table: FormatRow[] }) {
  const [r, setR] = useState(rounds);
  const [t, setT] = useState(top);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const suggested = players >= 4 ? recommendFormat(players, table) : null;
  const tops = [0, 2, 4, 8, 16].filter((n) => n <= players);
  const dirty = r !== rounds || t !== top;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => { e.preventDefault(); start(async () => setState(await setStructure(id, r, t))); }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">Rondas suizas
          <select value={r} onChange={(e) => setR(Number(e.target.value))} className={inputClass}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">Top cut
          <select value={t} onChange={(e) => setT(Number(e.target.value))} className={inputClass}>
            {tops.map((n) => <option key={n} value={n}>{n === 0 ? "Sin top" : n === 2 ? "Final (top 2)" : `Top ${n}`}</option>)}
          </select>
        </label>
      </div>
      {suggested && (
        <p className="text-xs text-mute">
          Recomendado para {players} jugadores: {suggested.swissRounds} rondas y top {suggested.topCut}.
        </p>
      )}
      <Notice state={state} />
      {dirty && <button className={`${buttonClass("secondary")} self-start`} disabled={pending}>{pending ? "Guardando…" : "Guardar estructura"}</button>}
    </form>
  );
}
