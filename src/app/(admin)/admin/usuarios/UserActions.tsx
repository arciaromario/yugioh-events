"use client";

import { UserCheck, UserX } from "lucide-react";
import { useState, useTransition } from "react";
import type { ActionState } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { ROLE_LABEL, type UserRole } from "@/lib/types";
import { setUserActive, setUserRole } from "./actions";

const small = "min-h-11 px-3 text-sm";
const ROLES: UserRole[] = ["player", "organizer", "admin"];

const ROLE_HINT: Record<UserRole, string> = {
  player: "Juega: reserva puestos y reporta sus partidas.",
  organizer: "Además crea torneos y gestiona los suyos.",
  admin: "Gestiona la plataforma y cualquier torneo.",
};

/**
 * Rol y estado de una cuenta (RF-04, RF-59, RF-73). Cada cambio pide confirmación;
 * Postgres impide cambiarse a uno mismo y dejar el grupo sin admin.
 */
export function UserActions({ userId, alias, active, role }: {
  userId: string; alias: string; active: boolean; role: UserRole;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>();
  const [next, setNext] = useState<UserRole>(role);
  const [confirming, setConfirming] = useState<"role" | "deactivate" | null>(null);
  const run = (fn: () => Promise<ActionState>) => start(async () => { setState(await fn()); setConfirming(null); });

  if (confirming) {
    const text = confirming === "deactivate"
      ? <>¿Desactivar a <b>{alias}</b>? No podrá entrar a la app hasta que lo reactives. Su historial y su Elo se conservan.</>
      : <>¿Cambiar el rol de <b>{alias}</b> de {ROLE_LABEL[role]} a <b>{ROLE_LABEL[next]}</b>? {ROLE_HINT[next]}</>;
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3">
        <p className="text-sm">{text}</p>
        <div className="flex flex-wrap gap-2">
          <button className={`${buttonClass("danger")} ${small}`} disabled={pending}
            onClick={() => run(() => confirming === "deactivate" ? setUserActive(userId, false) : setUserRole(userId, next))}>
            {pending ? "Un momento…" : confirming === "deactivate" ? "Sí, desactivar" : "Cambiar rol"}
          </button>
          <button className={`${buttonClass("secondary")} ${small}`} disabled={pending}
            onClick={() => { setConfirming(null); setNext(role); }}>
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {active ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-40 flex-1 text-sm font-semibold">Rol
            <select value={next} onChange={(e) => setNext(e.target.value as UserRole)} className={inputClass}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </label>
          {next !== role && (
            <button className={`${buttonClass()} ${small}`} disabled={pending} onClick={() => setConfirming("role")}>Guardar rol</button>
          )}
          <button className={`${buttonClass("danger-outline")} ${small}`} disabled={pending} onClick={() => setConfirming("deactivate")}>
            <UserX aria-hidden className="size-4" /> Desactivar
          </button>
        </div>
      ) : (
        <button className={`${buttonClass("secondary")} ${small} self-start`} disabled={pending} onClick={() => run(() => setUserActive(userId, true))}>
          <UserCheck aria-hidden className="size-4" /> {pending ? "Reactivando…" : "Reactivar"}
        </button>
      )}
      <Notice state={state} />
    </div>
  );
}
