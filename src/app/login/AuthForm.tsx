"use client";

import { useActionState, useState } from "react";
import { signIn, signUp } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";

export function AuthForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState(signIn, undefined);
  const [upState, upAction, upPending] = useActionState(signUp, undefined);
  const state = mode === "in" ? inState : upState;
  const pending = inPending || upPending;

  return (
    <form action={mode === "in" ? inAction : upAction} className="flex flex-col gap-3">
      {mode === "up" && (
        <input name="alias" placeholder="Alias de duelista" required minLength={2} maxLength={24} className={inputClass} />
      )}
      <input name="email" type="email" placeholder="Email" autoComplete="email" required className={inputClass} />
      <input
        name="password" type="password" placeholder="Contraseña" minLength={6} required className={inputClass}
        autoComplete={mode === "in" ? "current-password" : "new-password"}
      />
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      <button className={buttonClass} disabled={pending}>
        {mode === "in" ? "Iniciar sesión" : "Crear cuenta"}
      </button>
      <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="min-h-11 text-sm text-brand">
        {mode === "in" ? "¿No tienes cuenta? Regístrate" : "¿Ya tienes cuenta? Inicia sesión"}
      </button>
    </form>
  );
}
