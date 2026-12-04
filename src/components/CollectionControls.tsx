"use client";

import { Minus, Plus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { setCollection } from "@/app/(app)/cartas/carpeta/actions";
import { Notice } from "@/components/ui";
import type { CollectionKind, Holding } from "@/lib/collection";

const ROWS: { kind: CollectionKind; label: string; hint: string }[] = [
  { kind: "have", label: "La tengo", hint: "copias en tu colección" },
  { kind: "want", label: "La busco", hint: "copias que te faltan" },
];

/**
 * Tengo y Busco de una carta (RF-99): cada fila con − y +, se guarda al tocar. Con
 * `compact` va en una sola línea por fila (listas de la carpeta).
 */
export function CollectionControls({ cardId, cardName, initial, only, compact }: {
  cardId: number;
  cardName: string;
  initial: Holding;
  /** Solo una de las dos filas (las listas de Tengo o de Busco). */
  only?: CollectionKind;
  compact?: boolean;
}) {
  const [value, setValue] = useState<Holding>(initial);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();
  const seq = useRef(0);

  const change = (kind: CollectionKind, next: number) => {
    const before = value[kind];
    const q = Math.max(0, Math.min(99, next));
    if (q === before) return;
    setValue((v) => ({ ...v, [kind]: q }));
    setError(undefined);
    const id = ++seq.current;
    start(async () => {
      const r = await setCollection(cardId, kind, q);
      if (r.error && id === seq.current) {
        setValue((v) => ({ ...v, [kind]: before }));
        setError(r.error);
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {ROWS.filter((r) => !only || r.kind === only).map(({ kind, label, hint }) => (
        <Stepper
          key={kind}
          label={only ? undefined : label}
          name={`${label}: ${cardName}`}
          hint={compact ? undefined : hint}
          value={value[kind]}
          onChange={(n) => change(kind, n)}
        />
      ))}
      <Notice state={{ error }} />
    </div>
  );
}

function Stepper({ label, name, hint, value, onChange }: {
  label?: string; name: string; hint?: string; value: number; onChange: (n: number) => void;
}) {
  const btn = "flex size-11 items-center justify-center rounded-lg border border-line bg-bg text-ink hover:border-brand disabled:opacity-40";
  return (
    <div role="group" aria-label={name} className="flex items-center gap-3">
      {label && (
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{label}</span>
          {hint && <span className="block text-xs text-mute">{value ? `${value} ${hint}` : "Ninguna"}</span>}
        </span>
      )}
      <div className="flex items-center gap-1">
        <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value === 0} aria-label="Una menos">
          <Minus aria-hidden className="size-4" />
        </button>
        <output aria-live="polite" className="w-8 text-center font-display text-lg font-bold tabular-nums">{value}</output>
        <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value === 99} aria-label="Una más">
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
