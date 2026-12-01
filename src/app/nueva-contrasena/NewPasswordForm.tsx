"use client";

import { useActionState } from "react";
import { updatePassword } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { keepValues } from "@/components/forms";

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">
        Contraseña nueva
        <input name="password" type="password" minLength={6} required autoComplete="new-password"
          aria-describedby="pw-hint" className={inputClass} />
        <span id="pw-hint" className="mt-1 block text-xs font-normal text-mute">Mínimo 6 caracteres.</span>
      </label>
      <label className="text-sm font-semibold">
        Repítela
        <input name="confirm" type="password" minLength={6} required autoComplete="new-password" className={inputClass} />
      </label>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Guardando…" : "Guardar contraseña"}</button>
    </form>
  );
}
