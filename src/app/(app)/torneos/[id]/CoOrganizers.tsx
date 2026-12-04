"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { addCoOrganizer, removeCoOrganizer } from "./actions";

type Person = { id: string; alias: string; avatar_url: string | null };

/**
 * Dueño y co-organizadores del torneo (RF-68). Solo el dueño o un admin los cambia;
 * se elige entre quienes tienen rol de organizador o admin.
 */
export function CoOrganizers({ id, owner, cos, candidates, canEdit }: {
  id: string; owner: Person | null; cos: Person[]; candidates: Person[]; canEdit: boolean;
}) {
  const [user, setUser] = useState("");
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-line border-y border-line">
        {owner && (
          <li className="flex min-h-14 items-center gap-3 py-2">
            <Avatar alias={owner.alias} url={owner.avatar_url} size={32} />
            <span className="min-w-0 flex-1 truncate font-semibold">{owner.alias}</span>
            <span className="rounded-full bg-brand-solid/10 px-2 py-0.5 text-xs font-semibold text-brand">Dueño</span>
          </li>
        )}
        {cos.map((c) => (
          <li key={c.id} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
            <Avatar alias={c.alias} url={c.avatar_url} size={32} />
            <span className="min-w-0 flex-1 truncate font-semibold">{c.alias}</span>
            {canEdit && (
              <ActionButton small icon="trash" variant="danger-outline" label="Quitar"
                action={removeCoOrganizer.bind(null, id, c.id)}
                confirm={{ text: `¿Quitar a ${c.alias} de co-organizador? Dejará de poder gestionar este torneo.`, cta: "Quitar" }} />
            )}
          </li>
        ))}
      </ul>
      {cos.length === 0 && <p className="text-sm text-mute">Sin co-organizadores.</p>}
      {canEdit && candidates.length > 0 && (
        <form className="flex flex-col gap-2"
          onSubmit={(e) => { e.preventDefault(); if (user) start(async () => { const r = await addCoOrganizer(id, user); setState(r); if (!r?.error) setUser(""); }); }}>
          <label htmlFor="add-co" className="text-sm font-semibold">Añadir co-organizador</label>
          <div className="flex gap-2">
            <select id="add-co" value={user} onChange={(e) => setUser(e.target.value)} className={inputClass}>
              <option value="">Elige un organizador…</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
            </select>
            <button className={`${buttonClass("secondary")} shrink-0`} disabled={!user || pending}>{pending ? "Añadiendo…" : "Añadir"}</button>
          </div>
          <Notice state={state} />
        </form>
      )}
      {canEdit && candidates.length === 0 && (
        <p className="text-xs text-mute">Para añadir co-organizadores, un admin tiene que dar antes el rol de Organizador a esas personas.</p>
      )}
      {!canEdit && <p className="text-xs text-mute">Solo el dueño o un admin cambia a los co-organizadores.</p>}
    </div>
  );
}
