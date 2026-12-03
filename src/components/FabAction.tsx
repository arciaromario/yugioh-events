"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { ACTION_ICONS, type ActionIcon } from "@/components/actionIcons";
import { Notice, buttonClass } from "@/components/ui";
import { ABOVE_BOTTOM_NAV } from "./nav";

/**
 * Botón flotante que ejecuta la acción principal de la pantalla (p. ej. «Iniciar torneo»).
 * Con `confirm` abre antes un panel que explica qué va a pasar, porque estas acciones
 * no se pueden deshacer. Se cierra con Escape o «Cancelar».
 */
export function FabAction({ label, icon, action, confirm }: {
  label: string;
  icon: ActionIcon;
  action: () => Promise<ActionState>;
  confirm?: { title: string; text: string; cta: string };
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const firstButton = useRef<HTMLButtonElement>(null);
  const Icon = ACTION_ICONS[icon];

  useEffect(() => {
    if (!open) return;
    firstButton.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !pending && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending]);

  const run = () => start(async () => {
    const res = await action();
    setState(res);
    if (!res?.error) setOpen(false);
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 z-30" style={{ bottom: `var(--fab-bottom, ${ABOVE_BOTTOM_NAV})` }}>
      <div className="mx-auto flex max-w-[var(--fab-max,36rem)] flex-col items-end gap-2 px-4">
        {open && confirm && (
          <div role="dialog" aria-modal="false" aria-labelledby="fab-confirm-title"
            className="pointer-events-auto w-full rounded-2xl border border-line bg-bg p-4 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)]">
            <h2 id="fab-confirm-title" className="font-display text-lg font-bold">{confirm.title}</h2>
            <p className="mt-1 text-sm text-mute">{confirm.text}</p>
            <div className="mt-3"><Notice state={state} /></div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button ref={firstButton} className={buttonClass("secondary")} disabled={pending} onClick={() => setOpen(false)}>Cancelar</button>
              <button className={buttonClass()} disabled={pending} onClick={run}>
                <Icon aria-hidden className="size-4" /> {pending ? "Un momento…" : confirm.cta}
              </button>
            </div>
          </div>
        )}
        {!confirm && state?.error && (
          <div className="pointer-events-auto w-full rounded-xl border border-line bg-bg p-3 shadow-lg"><Notice state={state} /></div>
        )}
        {!open && (
          <button
            onClick={() => (confirm ? (setState(undefined), setOpen(true)) : run())}
            disabled={pending}
            aria-haspopup={confirm ? "dialog" : undefined}
            className="pointer-events-auto inline-flex min-h-14 items-center gap-2 rounded-2xl bg-brand-solid pr-5 pl-4 font-semibold text-on-brand shadow-[0_6px_20px_-4px_rgb(0_0_0/0.35)] transition-colors hover:bg-brand-solid/90 disabled:opacity-60"
          >
            <Icon aria-hidden className="size-5" /> {pending ? "Un momento…" : label}
          </button>
        )}
      </div>
    </div>
  );
}
