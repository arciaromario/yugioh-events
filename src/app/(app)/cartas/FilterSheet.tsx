"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { buttonClass, inputClass } from "@/components/ui";
import {
  ATTRIBUTE_LABEL, BAN_LABEL, FRAMES, RACE_LABEL, SPELL_TRAP_LABEL, SPELL_TYPES, TRAP_TYPES, type CardKind,
} from "@/lib/cards";
import type { CardFilters } from "./actions";

interface Props {
  open: boolean;
  onClose: () => void;
  filters: CardFilters;
  update: (patch: Partial<CardFilters>) => void;
  clear: () => void;
  changeKind: (kind: CardKind | undefined) => void;
  archetypes: string[];
  /** Resultados con los filtros actuales; null mientras se busca. */
  total: number | null;
}

const numberFormat = new Intl.NumberFormat("es");
const byLabel = (labels: Record<string, string>) =>
  Object.entries(labels).sort((a, b) => a[1].localeCompare(b[1], "es"));

/**
 * Panel de filtros (RF-48). Es un <dialog> nativo: atrapa el foco y se cierra con Esc.
 * Los filtros se aplican al cambiarlos; el botón principal solo cierra el panel.
 */
export function FilterSheet({ open, onClose, filters: f, update, clear, changeKind, archetypes, total }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const monster = f.kind === "monster";
  const isLink = f.frame === "link";
  const subtypes = f.kind === "spell" ? SPELL_TYPES : f.kind === "trap" ? TRAP_TYPES : [];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-labelledby="filters-title"
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none rounded-t-2xl border border-line bg-bg p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:max-w-lg sm:rounded-2xl"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center justify-between border-b border-line py-1 pl-4 pr-1">
          <h2 id="filters-title" className="font-display text-lg font-bold">Filtros</h2>
          <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-mute hover:text-ink" aria-label="Cerrar filtros">
            <X aria-hidden className="size-5" />
          </button>
        </header>

        <div className="flex flex-col gap-4 overflow-y-auto p-4">
          <Field label="Tipo de carta" id="f-kind">
            <select id="f-kind" value={f.kind ?? ""} onChange={(e) => changeKind((e.target.value || undefined) as CardKind | undefined)} className={inputClass}>
              <option value="">Todas</option>
              <option value="monster">Monstruo</option>
              <option value="spell">Mágica</option>
              <option value="trap">Trampa</option>
            </select>
          </Field>

          {monster && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Clase" id="f-frame">
                <select id="f-frame" value={f.frame ?? ""} onChange={(e) => update({ frame: e.target.value || undefined })} className={inputClass}>
                  <option value="">Todas</option>
                  {FRAMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Deck" id="f-deck">
                <select
                  id="f-deck"
                  value={f.extra === true ? "extra" : f.extra === false ? "main" : ""}
                  onChange={(e) => update({ extra: e.target.value === "extra" ? true : e.target.value === "main" ? false : undefined })}
                  className={inputClass}
                >
                  <option value="">Main y Extra</option>
                  <option value="main">Main Deck</option>
                  <option value="extra">Extra Deck</option>
                </select>
              </Field>
              <Field label="Atributo" id="f-attr">
                <select id="f-attr" value={f.attribute ?? ""} onChange={(e) => update({ attribute: e.target.value || undefined })} className={inputClass}>
                  <option value="">Todos</option>
                  {byLabel(ATTRIBUTE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Tipo" id="f-race">
                <select id="f-race" value={f.race ?? ""} onChange={(e) => update({ race: e.target.value || undefined })} className={inputClass}>
                  <option value="">Todos</option>
                  {byLabel(RACE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
            </div>
          )}

          {subtypes.length > 0 && (
            <Field label={f.kind === "spell" ? "Tipo de mágica" : "Tipo de trampa"} id="f-sub">
              <select id="f-sub" value={f.race ?? ""} onChange={(e) => update({ race: e.target.value || undefined })} className={inputClass}>
                <option value="">Todas</option>
                {subtypes.map((v) => <option key={v} value={v}>{SPELL_TRAP_LABEL[v]}</option>)}
              </select>
            </Field>
          )}

          {monster && (isLink
            ? <Range label="Valor de Link" name="link" min={1} max={6} f={f} update={update} />
            : <Range label="Nivel o rango" name="level" min={0} max={13} f={f} update={update} />)}
          {monster && <Range label="ATK" name="atk" min={0} max={5000} step={100} f={f} update={update} />}
          {monster && !isLink && <Range label="DEF" name="def" min={0} max={5000} step={100} f={f} update={update} />}

          <Field label="Arquetipo" id="f-arch">
            <input
              id="f-arch"
              list="f-arch-list"
              value={f.archetype ?? ""}
              onChange={(e) => update({ archetype: e.target.value || undefined })}
              placeholder="Por ejemplo, Blue-Eyes"
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="f-arch-list">{archetypes.map((a) => <option key={a} value={a} />)}</datalist>
          </Field>

          <Field label="Banlist TCG" id="f-ban">
            <select id="f-ban" value={f.ban ?? ""} onChange={(e) => update({ ban: (e.target.value || undefined) as CardFilters["ban"] })} className={inputClass}>
              <option value="">Cualquiera</option>
              {(["Forbidden", "Limited", "Semi-Limited", "Unlimited"] as const).map((v) => <option key={v} value={v}>{BAN_LABEL[v]}</option>)}
            </select>
          </Field>
        </div>

        <footer className="flex gap-2 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={clear} className={`${buttonClass("secondary")} flex-1`}>Quitar filtros</button>
          <button type="button" onClick={onClose} className={`${buttonClass("primary")} flex-1`}>
            {total == null ? "Ver cartas" : `Ver ${numberFormat.format(total)} ${total === 1 ? "carta" : "cartas"}`}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-mute">{label}</label>
      {children}
    </div>
  );
}

type RangeName = "level" | "link" | "atk" | "def";

function Range({ label, name, min, max, step = 1, f, update }: {
  label: string; name: RangeName; min: number; max: number; step?: number;
  f: CardFilters; update: (patch: Partial<CardFilters>) => void;
}) {
  const lo = `${name}_min` as const;
  const hi = `${name}_max` as const;
  const set = (key: typeof lo | typeof hi, v: string) => update({ [key]: v === "" ? undefined : Math.max(min, Math.min(max, Number(v))) });
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold text-mute">{label}</legend>
      <div className="flex items-center gap-2">
        <input type="number" inputMode="numeric" aria-label={`${label} mínimo`} placeholder="Mín." min={min} max={max} step={step}
          value={f[lo] ?? ""} onChange={(e) => set(lo, e.target.value)} className={inputClass} />
        <span aria-hidden className="text-mute">–</span>
        <input type="number" inputMode="numeric" aria-label={`${label} máximo`} placeholder="Máx." min={min} max={max} step={step}
          value={f[hi] ?? ""} onChange={(e) => set(hi, e.target.value)} className={inputClass} />
      </div>
    </fieldset>
  );
}
