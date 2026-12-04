"use client";

import { useState, useTransition } from "react";
import { setPushMuted } from "@/app/(app)/perfil/opciones/actions";
import { PUSH_CATEGORIES, type PushCategory } from "@/lib/notifications";
import { Notice } from "./ui";

/**
 * Qué avisos llegan al móvil, por categoría (Perfil → Opciones). Vale para todos los
 * dispositivos de la cuenta; la campana de Avisos los muestra siempre.
 */
export function PushPreferences({ initialMuted }: { initialMuted: string[] }) {
  const [muted, setMuted] = useState(initialMuted);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function toggle(category: PushCategory, on: boolean) {
    const previous = muted;
    setMuted(on ? muted.filter((c) => c !== category) : [...muted, category]);
    setError(undefined);
    startTransition(async () => {
      const res = await setPushMuted(category, !on);
      if (res.error) {
        setMuted(previous);
        setError(res.error);
      } else if (res.muted) {
        setMuted(res.muted);
      }
    });
  }

  return (
    <fieldset className="flex flex-col gap-2" aria-busy={pending}>
      <legend className="mb-2 font-semibold">Qué te avisamos en el móvil</legend>
      <ul className="divide-y divide-line rounded-xl border border-line bg-card">
        {PUSH_CATEGORIES.map(({ key, label, hint }) => {
          const on = !muted.includes(key);
          return (
            <li key={key}>
              <label className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-mute">{hint}</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={on}
                  onChange={(e) => toggle(key, e.target.checked)}
                  className="switch"
                />
              </label>
            </li>
          );
        })}
      </ul>
      <Notice state={error ? { error } : undefined} />
    </fieldset>
  );
}
