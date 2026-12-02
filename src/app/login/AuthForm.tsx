"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signInWithGoogle, signUp } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { keepValues } from "@/components/forms";

export function AuthForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState(signIn, undefined);
  const [upState, upAction, upPending] = useActionState(signUp, undefined);
  const [googleState, googleAction, googlePending] = useActionState(signInWithGoogle, undefined);
  const state = mode === "in" ? inState : upState;
  const pending = inPending || upPending;

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={keepValues(mode === "in" ? inAction : upAction)} className="flex flex-col gap-3">
        {mode === "up" && (
          <label className="text-sm font-semibold">
            Alias de duelista
            <input name="alias" required minLength={2} maxLength={24} autoComplete="nickname" className={inputClass} />
          </label>
        )}
        <label className="text-sm font-semibold">
          Email
          <input name="email" type="email" autoComplete="email" required className={inputClass} />
        </label>
        <label className="text-sm font-semibold">
          Contraseña
          <input
            name="password" type="password" minLength={6} required className={inputClass}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            aria-describedby={mode === "up" ? "password-hint" : undefined}
          />
          {mode === "up" && <span id="password-hint" className="mt-1 block text-xs font-normal text-mute">Mínimo 6 caracteres.</span>}
        </label>
        {mode === "in" && (
          <Link href="/recuperar" className="-mt-1 inline-flex min-h-11 items-center self-end text-sm font-semibold text-brand">
            ¿Olvidaste tu contraseña?
          </Link>
        )}
        <Notice state={state} />
        <button className={buttonClass()} disabled={pending || googlePending}>
          {pending ? "Un momento…" : mode === "in" ? "Iniciar sesión" : "Crear cuenta"}
        </button>
      </form>

      <p className="text-center text-sm text-mute">o continúa con</p>
      <Notice state={googleState} />
      <form onSubmit={keepValues(googleAction)}>
        <button className={`${buttonClass("secondary")} w-full`} disabled={pending || googlePending}>
          <LogIn aria-hidden className="size-4" />
          {googlePending ? "Abriendo Google…" : "Continuar con Google"}
        </button>
      </form>

      <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="min-h-11 text-sm font-semibold text-brand">
        {mode === "in" ? "¿No tienes cuenta? Regístrate" : "¿Ya tienes cuenta? Inicia sesión"}
      </button>
    </div>
  );
}
