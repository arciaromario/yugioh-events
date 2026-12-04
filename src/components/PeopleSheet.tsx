"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { PersonRow } from "@/app/(app)/jugadores/actions";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { Sheet } from "@/components/Sheet";
import { inputClass } from "@/components/ui";

/**
 * Lista de personas en un panel (seguidores, seguidos o me gusta: RF-121, RF-122, RF-129),
 * con buscador por alias y «Seguir» en cada fila. La lista se pide al abrirla.
 */
export function PeopleSheet({ open, onClose, title, load, empty, onFollowChange }: {
  open: boolean; onClose: () => void; title: string; empty: string;
  load: () => Promise<PersonRow[]>;
  onFollowChange?: (on: boolean) => void;
}) {
  const [people, setPeople] = useState<PersonRow[] | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setPeople(null);
    setQ("");
    load().then((r) => alive && setPeople(r)).catch(() => alive && setPeople([]));
    return () => { alive = false; };
    // Se vuelve a pedir en cada apertura: así refleja lo último.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const term = q.trim().toLocaleLowerCase("es");
  const shown = (people ?? []).filter((p) => p.alias.toLocaleLowerCase("es").includes(term));

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-3">
        {people && people.length > 8 && (
          <label className="relative">
            <span className="sr-only">Buscar por alias</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por alias"
              className={`${inputClass} !mt-0 pl-9`} />
          </label>
        )}
        {people === null ? (
          <p role="status" className="py-6 text-center text-sm text-mute">Cargando…</p>
        ) : people.length === 0 ? (
          <p className="py-6 text-center text-sm text-mute">{empty}</p>
        ) : shown.length === 0 ? (
          <p role="status" className="py-6 text-center text-sm text-mute">Nadie con «{q.trim()}».</p>
        ) : (
          <ul className="-mx-4 divide-y divide-line">
            {shown.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-4 py-2">
                <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} onClick={onClose}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                  <Avatar alias={p.alias} url={p.avatar_url} size={36} />
                  <span className="truncate font-semibold">{p.alias}</span>
                  {p.isMe && <span className="shrink-0 text-xs text-mute">(tú)</span>}
                </Link>
                {!p.isMe && <FollowButton playerId={p.id} alias={p.alias} following={p.iFollow} onChange={onFollowChange} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
