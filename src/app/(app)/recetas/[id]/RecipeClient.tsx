"use client";

import { Bookmark, Copy, Heart } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { FabAction } from "@/components/FabAction";
import { ABOVE_BOTTOM_NAV } from "@/components/nav";
import { Notice, buttonClass } from "@/components/ui";
import { YdkExport } from "@/components/YdkExport";
import type { Zone } from "@/lib/domain/decks";
import { copyRecipe, toggleFavorite, toggleLike } from "../actions";

/**
 * Me gusta y favorita (RF-90). Se pintan al momento y vuelven atrás si el servidor falla.
 * El autor no puede darse me gusta, pero sí guardar su receta en favoritas.
 */
export function RecipeToggles({ recipeId, likes, liked, favorite, canLike }: {
  recipeId: string; likes: number; liked: boolean; favorite: boolean; canLike: boolean;
}) {
  const [like, setLike] = useState({ on: liked, n: likes });
  const [fav, setFav] = useState(favorite);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  const flipLike = () => {
    const before = like;
    setLike({ on: !like.on, n: like.n + (like.on ? -1 : 1) });
    setError(undefined);
    start(async () => { const r = await toggleLike(recipeId, !before.on); if (r?.error) { setLike(before); setError(r.error); } });
  };
  const flipFav = () => {
    const before = fav;
    setFav(!fav);
    setError(undefined);
    start(async () => { const r = await toggleFavorite(recipeId, !before); if (r?.error) { setFav(before); setError(r.error); } });
  };

  const chip = (on: boolean) =>
    `${buttonClass("secondary")} ${on ? "!border-brand !bg-brand-solid/10" : ""}`;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        {canLike ? (
          <button type="button" aria-pressed={like.on} onClick={flipLike} className={chip(like.on)}>
            <Heart aria-hidden className={`size-4 ${like.on ? "fill-current" : ""}`} />
            Me gusta <span className="tabular-nums text-mute">{like.n}</span>
          </button>
        ) : (
          <p className="inline-flex min-h-11 items-center gap-2 px-1 text-sm text-mute">
            <Heart aria-hidden className="size-4" /> <span className="tabular-nums">{like.n}</span> me gusta
          </p>
        )}
        <button type="button" aria-pressed={fav} onClick={flipFav} className={chip(fav)}>
          <Bookmark aria-hidden className={`size-4 ${fav ? "fill-current" : ""}`} /> {fav ? "En favoritas" : "Favorita"}
        </button>
      </div>
      {error && <Notice state={{ error }} />}
    </div>
  );
}

/**
 * «Copiar a mis decks» (RF-89). Si ya tienes los decks que permite tu plan, abre un panel para sustituir el
 * contenido de uno de ellos o descargar el .ydk.
 */
export function CopyRecipe({ recipeId, version, full, decks, name, entries }: {
  recipeId: string;
  version: number;
  full: boolean;
  decks: { id: string; name: string }[];
  name: string;
  entries: { card_id: number; zone: Zone; quantity: number }[];
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<string>();
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const first = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !pending && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  if (!full) {
    return <FabAction label="Copiar a mis decks" icon="copy" action={() => copyRecipe(recipeId, version, null)} />;
  }

  const replace = () => start(async () => {
    if (!target) return;
    setState(await copyRecipe(recipeId, version, target));
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 z-30" style={{ bottom: `var(--fab-bottom, ${ABOVE_BOTTOM_NAV})` }}>
      <div className="mx-auto flex max-w-[var(--fab-max,36rem)] flex-col items-end gap-2 px-4">
        {open ? (
          <div role="dialog" aria-modal="false" aria-labelledby={`${id}-t`}
            className="pointer-events-auto flex max-h-[70dvh] w-full flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-bg p-4 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)]">
            <h2 id={`${id}-t`} className="font-display text-lg font-bold">Ya tienes los decks de tu plan</h2>
            <p className="text-sm text-mute">Elige uno para sustituir sus cartas por las de esta receta. Se pierden las que tenía.</p>
            <fieldset className="flex flex-col gap-1">
              <legend className="sr-only">Deck que se sustituye</legend>
              {decks.map((d, i) => (
                <label key={d.id} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-card">
                  <input ref={i === 0 ? first : undefined} type="radio" name={`${id}-deck`} value={d.id}
                    checked={target === d.id} onChange={() => setTarget(d.id)} className="size-5 accent-[var(--brand-solid)]" />
                  <span className="truncate">{d.name}</span>
                </label>
              ))}
            </fieldset>
            <Notice state={state} />
            <div className="grid grid-cols-2 gap-2">
              <button className={buttonClass("secondary")} disabled={pending} onClick={() => setOpen(false)}>Cancelar</button>
              <button className={buttonClass("danger")} disabled={pending || !target} onClick={replace}>
                {pending ? "Un momento…" : "Sustituir"}
              </button>
            </div>
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <h3 className="text-sm font-semibold">O llévatela en un archivo .ydk</h3>
              <YdkExport name={name} entries={entries} />
            </div>
          </div>
        ) : (
          <button
            onClick={() => { setState(undefined); setOpen(true); }}
            aria-haspopup="dialog"
            className="pointer-events-auto inline-flex min-h-14 items-center gap-2 rounded-2xl bg-brand-solid pr-5 pl-4 font-semibold text-on-brand shadow-[0_6px_20px_-4px_rgb(0_0_0/0.35)] transition-colors hover:bg-brand-solid/90"
          >
            <Copy aria-hidden className="size-5" /> Copiar a mis decks
          </button>
        )}
      </div>
    </div>
  );
}
