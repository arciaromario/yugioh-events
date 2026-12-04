"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { MAX_PLAYERS, TOP_SIZES, type FormatRow } from "@/lib/domain/format";
import type { AppSettings } from "@/lib/settings";
import { updateSettings } from "./actions";

const iconButton = "flex size-11 shrink-0 items-center justify-center rounded-lg border border-line text-mute hover:border-danger/50 hover:text-danger disabled:opacity-40";

function Num({ name, label, value, min, max, hint }: { name: string; label: string; value: number; min: number; max: number; hint?: string }) {
  return (
    <label className="text-sm font-semibold">
      {label}
      <input name={name} type="number" inputMode="numeric" required min={min} max={max} defaultValue={value} className={inputClass} />
      {hint && <span className="mt-1 block text-xs font-normal text-mute">{hint}</span>}
    </label>
  );
}

/** Formulario de configuración (RF-44). Las listas se editan en el cliente y se envían juntas. */
export function SettingsForm({ settings }: { settings: AppSettings }) {
  const [state, action, pending] = useActionState(updateSettings, undefined);
  const [formats, setFormats] = useState(settings.game_formats.map((f, i) => ({ key: i, value: f })));
  const [rows, setRows] = useState(settings.format_table.map((r, i) => ({ key: i, ...r })));
  const nextKey = () => Date.now() + Math.random();

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-8">
      <section aria-labelledby="sec-formatos" className="flex flex-col gap-3">
        <div>
          <h2 id="sec-formatos" className="font-display text-xl font-bold">Formatos de juego</h2>
          <p className="text-sm text-mute">Los que se pueden elegir al crear un torneo.</p>
        </div>
        <ul className="flex flex-col gap-2">
          {formats.map((f, i) => (
            <li key={f.key} className="flex gap-2">
              <label className="sr-only" htmlFor={`format-${f.key}`}>Formato {i + 1}</label>
              <input id={`format-${f.key}`} name="format" value={f.value} maxLength={40} required
                onChange={(e) => setFormats(formats.map((x) => x.key === f.key ? { ...x, value: e.target.value } : x))}
                className={inputClass} />
              <button type="button" aria-label={`Quitar ${f.value || "formato"}`} className={iconButton}
                disabled={formats.length === 1} onClick={() => setFormats(formats.filter((x) => x.key !== f.key))}>
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${buttonClass("secondary")} self-start px-3 text-sm`}
          onClick={() => setFormats([...formats, { key: nextKey(), value: "" }])}>
          <Plus aria-hidden className="size-4" /> Añadir formato
        </button>
      </section>

      <section aria-labelledby="sec-elo" className="flex flex-col gap-3 border-t border-line pt-6">
        <div>
          <h2 id="sec-elo" className="font-display text-xl font-bold">Elo</h2>
          <p className="text-sm text-mute">Se aplican a las partidas que se confirmen desde ahora, salvo que recalcules todo.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Num name="elo_initial" label="Elo inicial" value={settings.elo_initial} min={100} max={3000} />
          <Num name="ranking_min_matches" label="Mínimo para el ranking" value={settings.ranking_min_matches} min={0} max={50} hint="Partidas" />
          <Num name="k_base" label="Factor K" value={settings.k_base} min={1} max={100} />
          <Num name="k_provisional" label="K provisional" value={settings.k_provisional} min={1} max={100} />
          <Num name="provisional_games" label="Partidas provisionales" value={settings.provisional_games} min={0} max={50} hint="Con K provisional" />
        </div>
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input name="recalc" type="checkbox" className="mt-1 size-5 shrink-0" />
          <span>
            <span className="block font-semibold">Recalcular el Elo de todos con estos valores</span>
            <span className="text-mute">Reproduce todas las partidas confirmadas desde el principio. El ranking puede cambiar.</span>
          </span>
        </label>
      </section>

      <section aria-labelledby="sec-resultados" className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 id="sec-resultados" className="font-display text-xl font-bold">Resultados</h2>
        <Num name="confirm_timeout_minutes" label="Marcar sin confirmar tras (minutos)" value={settings.confirm_timeout_minutes} min={1} max={1440}
          hint="Pasado ese tiempo, los paneles destacan el resultado para que lo validen sus organizadores." />
      </section>

      <section aria-labelledby="sec-organizadores" className="flex flex-col gap-3 border-t border-line pt-6">
        <div>
          <h2 id="sec-organizadores" className="font-display text-xl font-bold">Límites de organizadores</h2>
          <p className="text-sm text-mute">Se aplican a quienes tienen el rol Organizador, no a los admins.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Num name="organizer_max_open" label="Torneos sin terminar" value={settings.organizer_max_open} min={1} max={50} hint="A la vez, como dueño" />
          <Num name="organizer_max_capacity" label="Cupo máximo" value={settings.organizer_max_capacity} min={4} max={64} hint="Jugadores por torneo" />
        </div>
      </section>

      <section aria-labelledby="sec-duelos" className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 id="sec-duelos" className="font-display text-xl font-bold">Duelos amistosos</h2>
        <div className="grid grid-cols-2 gap-3">
          <Num name="duel_weekly_cap" label="Con Elo por semana" value={settings.duel_weekly_cap} min={0} max={50}
            hint="Entre la misma pareja. Los demás no mueven el Elo; 0 los deja todos sin Elo." />
          <Num name="challenge_ttl_hours" label="Horas para responder" value={settings.challenge_ttl_hours} min={1} max={336}
            hint="Después, el reto caduca." />
          <Num name="max_pending_challenges" label="Retos sin respuesta" value={settings.max_pending_challenges} min={1} max={50}
            hint="Por jugador a la vez." />
        </div>
      </section>

      <section aria-labelledby="sec-publicaciones" className="flex flex-col gap-3 border-t border-line pt-6">
        <div>
          <h2 id="sec-publicaciones" className="font-display text-xl font-bold">Publicaciones</h2>
          <p className="text-sm text-mute">Límites contra el spam, por jugador. Las publicaciones al día dependen de su plan (Suscripciones → Planes).</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Num name="comments_per_hour" label="Comentarios por hora" value={settings.comments_per_hour} min={1} max={1000} />
          <Num name="shares_per_hour" label="Reenvíos por hora" value={settings.shares_per_hour} min={1} max={500} />
          <Num name="storage_limit_mb" label="Espacio del plan (MB)" value={settings.storage_limit_mb} min={100} max={1048576}
            hint="El de tu plan de Supabase: 1024 en el gratuito." />
        </div>
      </section>

      <section aria-labelledby="sec-estructura" className="flex flex-col gap-3 border-t border-line pt-6">
        <div>
          <h2 id="sec-estructura" className="font-display text-xl font-bold">Rondas y top según jugadores</h2>
          <p className="text-sm text-mute">Lo que se propone al cerrar las inscripciones. Cada fila vale hasta ese número de jugadores; la última llega a {MAX_PLAYERS}.</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2 text-xs font-semibold text-mute" aria-hidden>
          <span>Hasta (jugadores)</span><span>Rondas suizas</span><span>Top</span><span />
        </div>
        <ul className="flex flex-col gap-2">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2">
              <input name="row_max" type="number" inputMode="numeric" required min={4} max={MAX_PLAYERS} aria-label={`Fila ${i + 1}: hasta cuántos jugadores`}
                value={r.max} onChange={(e) => setRows(rows.map((x) => x.key === r.key ? { ...x, max: Number(e.target.value) } : x))} className={inputClass} />
              <input name="row_rounds" type="number" inputMode="numeric" required min={1} max={10} aria-label={`Fila ${i + 1}: rondas suizas`}
                value={r.rounds} onChange={(e) => setRows(rows.map((x) => x.key === r.key ? { ...x, rounds: Number(e.target.value) } : x))} className={inputClass} />
              <select name="row_top" aria-label={`Fila ${i + 1}: top`} value={r.top}
                onChange={(e) => setRows(rows.map((x) => x.key === r.key ? { ...x, top: Number(e.target.value) as FormatRow["top"] } : x))} className={inputClass}>
                {TOP_SIZES.map((t) => <option key={t} value={t}>{t === 0 ? "Sin top" : `Top ${t}`}</option>)}
              </select>
              <button type="button" aria-label={`Quitar la fila ${i + 1}`} className={iconButton}
                disabled={rows.length === 1} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={`${buttonClass("secondary")} self-start px-3 text-sm`} disabled={rows.length >= 10}
          onClick={() => setRows([...rows.slice(0, -1), { key: nextKey(), max: Math.min((rows.at(-2)?.max ?? 4) + 4, MAX_PLAYERS - 1), rounds: 4, top: 4 }, rows.at(-1)!])}>
          <Plus aria-hidden className="size-4" /> Añadir fila
        </button>
      </section>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] flex flex-col gap-2 rounded-xl border border-line bg-bg/95 p-3 backdrop-blur">
        <Notice state={state} />
        <button className={buttonClass()} disabled={pending}>{pending ? "Guardando…" : "Guardar configuración"}</button>
      </div>
    </form>
  );
}
