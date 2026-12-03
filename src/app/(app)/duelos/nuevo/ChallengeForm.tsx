"use client";

import { Info, Megaphone, Swords, UserRound } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { eloLeftNote } from "@/lib/domain/duels";
import { duelEloLeft, sendChallenge, sendOpenChallenge } from "../actions";

type Player = { id: string; alias: string; elo: number };

const CHOICE =
  "flex min-h-16 cursor-pointer flex-col justify-center rounded-lg border border-line bg-bg px-3 py-2 has-checked:border-brand has-checked:bg-brand-solid/8 has-focus-visible:outline-2 has-focus-visible:outline-brand";

/** Formulario para retar a otro jugador (RF-79) o publicar un reto abierto (RF-85). */
export function ChallengeForm({ players, decks, initialRival, cap, ttlHours, myElo, initialOpen }: {
  players: Player[];
  decks: { id: string; name: string }[];
  initialRival: string | null;
  cap: number;
  ttlHours: number;
  myElo: number;
  initialOpen: boolean;
}) {
  const [kind, setKind] = useState<"rival" | "open">(initialOpen && !initialRival ? "open" : "rival");
  const [directState, runDirect, directPending] = useActionState(sendChallenge, undefined);
  const [openState, runOpen, openPending] = useActionState(sendOpenChallenge, undefined);
  const open = kind === "open";
  const [state, run, pending] = open ? [openState, runOpen, openPending] : [directState, runDirect, directPending];
  const [rival, setRival] = useState(initialRival ?? "");
  const [left, setLeft] = useState<number | null>(null);

  // Avisa antes de enviar si el duelo ya no contará para el Elo (RF-83).
  useEffect(() => {
    let alive = true;
    if (!rival) { setLeft(null); return; }
    void duelEloLeft(rival).then((n) => alive && setLeft(n));
    return () => { alive = false; };
  }, [rival]);

  const rivalAlias = players.find((p) => p.id === rival)?.alias ?? "";
  const note = !open && rival && left !== null ? eloLeftNote(left, cap, rivalAlias) : null;

  return (
    <form onSubmit={keepValues(run)} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">¿A quién?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["rival", "A un jugador", "Eliges rival", UserRound], ["open", "Reto abierto", "Juega el primero", Megaphone]] as const).map(([v, label, hint, Icon]) => (
            <label key={v} className={CHOICE}>
              <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} className="sr-only" />
              <span className="flex items-center gap-1.5 font-semibold"><Icon aria-hidden className="size-4 text-brand" /> {label}</span>
              <span className="text-xs text-mute">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {open ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Franja de Elo <span className="font-normal text-mute">(opcional; el tuyo es {myElo})</span></legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              Desde
              <input name="elo_min" type="number" inputMode="numeric" min={0} max={5000} step={1} placeholder="Sin mínimo" className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Hasta
              <input name="elo_max" type="number" inputMode="numeric" min={0} max={5000} step={1} placeholder="Sin máximo" className={inputClass} />
            </label>
          </div>
          <p className="text-xs text-mute">Avisamos a los jugadores que entran en la franja. Caduca al final del día.</p>
        </fieldset>
      ) : (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Rival
          <select name="rival" required value={rival} onChange={(e) => setRival(e.target.value)} className={inputClass}>
            <option value="" disabled>Elige un jugador…</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.alias} · {p.elo}</option>)}
          </select>
        </label>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Formato</legend>
        <div className="grid grid-cols-2 gap-2">
          {([[3, "Bo3", "Al mejor de 3"], [1, "Bo1", "Una sola partida"]] as const).map(([v, label, hint]) => (
            <label key={v} className={CHOICE}>
              <input type="radio" name="best_of" value={v} defaultChecked={v === 3} className="sr-only" />
              <span className="font-display text-lg font-bold">{label}</span>
              <span className="text-xs text-mute">{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1 text-sm font-semibold">
        <span>Tu deck <span className="font-normal text-mute">(opcional)</span></span>
        <select name="deck" defaultValue="" className={inputClass}>
          <option value="">Sin indicar</option>
          {decks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-semibold">
        <span>Mensaje <span className="font-normal text-mute">(opcional)</span></span>
        <textarea name="message" maxLength={200} rows={2} placeholder="¿Hoy a las 6 en la tienda?" className={`${inputClass} py-2`} />
      </label>

      {note && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/10 p-3 text-sm">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-gold" /> {note}
        </p>
      )}

      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>
        <Swords aria-hidden className="size-4" /> {pending ? "Enviando…" : open ? "Publicar reto abierto" : "Enviar reto"}
      </button>
      {!open && <p className="-mt-2 text-center text-xs text-mute">El reto caduca si no responde en {ttlHours} horas.</p>}
    </form>
  );
}
