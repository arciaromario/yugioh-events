"use client";

import { Send } from "lucide-react";
import { useActionState } from "react";
import { keepValues } from "@/components/forms";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { ROLE_LABEL, type UserRole } from "@/lib/types";
import { inviteUser } from "./actions";

const ROLES: { value: UserRole; hint: string }[] = [
  { value: "player", hint: "Juega: reserva puestos, reta y reporta sus partidas." },
  { value: "organizer", hint: "Juega y además crea y gestiona sus torneos." },
  { value: "admin", hint: "Solo administra la plataforma: no juega ni organiza." },
];

/** Formulario de invitación (RF-113). */
export function InviteForm() {
  const [state, action, pending] = useActionState(inviteUser, undefined);

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-4">
      <label className="text-sm font-semibold">Email
        <input name="email" type="email" required autoComplete="off" placeholder="nombre@correo.com" className={inputClass} />
      </label>
      <label className="text-sm font-semibold">Alias
        <input name="alias" required minLength={2} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="off"
          aria-describedby="alias-hint" className={inputClass} />
        <span id="alias-hint" className="mt-1 block text-xs font-normal text-mute">
          Letras sin tilde, números y guion bajo. Lo podrá cambiar desde su perfil.
        </span>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Rol</legend>
        {ROLES.map((r) => (
          <label key={r.value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2 has-[:checked]:border-brand">
            <input type="radio" name="role" value={r.value} defaultChecked={r.value === "player"} className="mt-1 size-4" />
            <span className="text-sm">
              <span className="block font-semibold">{ROLE_LABEL[r.value]}</span>
              <span className="text-mute">{r.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>
        <Send aria-hidden className="size-4" /> {pending ? "Enviando…" : "Enviar invitación"}
      </button>
    </form>
  );
}
