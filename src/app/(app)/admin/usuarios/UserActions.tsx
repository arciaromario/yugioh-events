"use client";

import { ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import { setUserActive, setUserRole, type ActionState } from "@/app/actions";
import { Notice, buttonClass } from "@/components/ui";

const small = "min-h-11 px-3 text-sm";

export function UserActions({ userId, alias, active, role }: {
  userId: string; alias: string; active: boolean; role: "player" | "admin";
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const [confirming, setConfirming] = useState(false);
  const run = (fn: () => Promise<ActionState>) => start(async () => { setState(await fn()); setConfirming(false); });

  if (confirming) {
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3">
        <p className="text-sm">
          ¿Desactivar a <b>{alias}</b>? No podrá entrar a la app hasta que lo reactives.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("danger")} ${small}`} disabled={pending} onClick={() => run(() => setUserActive(userId, false))}>
            {pending ? "Desactivando…" : "Sí, desactivar"}
          </button>
          <button className={`${buttonClass("secondary")} ${small}`} disabled={pending} onClick={() => setConfirming(false)}>
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        {active ? (
          <>
            <button className={`${buttonClass("secondary")} ${small}`} disabled={pending}
              onClick={() => run(() => setUserRole(userId, role === "admin" ? "player" : "admin"))}>
              {role === "admin"
                ? <><ShieldOff aria-hidden className="size-4" /> Quitar admin</>
                : <><ShieldCheck aria-hidden className="size-4" /> Hacer admin</>}
            </button>
            <button className={`${buttonClass("danger-outline")} ${small}`} disabled={pending} onClick={() => setConfirming(true)}>
              <UserX aria-hidden className="size-4" /> Desactivar
            </button>
          </>
        ) : (
          <button className={`${buttonClass("secondary")} ${small}`} disabled={pending} onClick={() => run(() => setUserActive(userId, true))}>
            <UserCheck aria-hidden className="size-4" /> {pending ? "Reactivando…" : "Reactivar"}
          </button>
        )}
      </div>
      <Notice state={state} />
    </div>
  );
}
