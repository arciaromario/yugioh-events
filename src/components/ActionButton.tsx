"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { ACTION_ICONS, type ActionIcon } from "@/components/actionIcons";
import { Notice, buttonClass } from "@/components/ui";

type Variant = Parameters<typeof buttonClass>[0];

/** Botón de acción secundaria. Con `confirm` pide confirmación en línea antes de ejecutar. */
export function ActionButton({ label, icon, action, variant = "secondary", confirm, small, pendingLabel }: {
  label: string;
  icon?: ActionIcon;
  action: () => Promise<ActionState>;
  variant?: Variant;
  confirm?: { text: string; cta: string };
  small?: boolean;
  pendingLabel?: string;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const [asking, setAsking] = useState(false);
  const Icon = icon ? ACTION_ICONS[icon] : null;
  const size = small ? "min-h-11 px-3 text-sm" : "";
  const run = () => start(async () => { setState(await action()); setAsking(false); });

  if (asking && confirm) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3">
        <p className="text-sm">{confirm.text}</p>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("danger")} ${size}`} disabled={pending} onClick={run}>
            {pending ? pendingLabel ?? "Un momento…" : confirm.cta}
          </button>
          <button className={`${buttonClass("secondary")} ${size}`} disabled={pending} onClick={() => setAsking(false)}>Cancelar</button>
        </div>
        <Notice state={state} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <button className={`${buttonClass(variant)} ${size}`} disabled={pending} onClick={() => (confirm ? setAsking(true) : run())}>
        {Icon && <Icon aria-hidden className="size-4" />} {pending ? pendingLabel ?? "Un momento…" : label}
      </button>
      <Notice state={state} />
    </div>
  );
}
