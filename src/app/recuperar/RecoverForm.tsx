"use client";

import { ArrowLeft, MailCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "@/app/actions";
import { Notice, buttonClass, inputClass, linkClass } from "@/components/ui";
import { keepValues } from "@/components/forms";

export function RecoverForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);

  if (state?.ok) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <MailCheck aria-hidden className="size-8 text-ok" />
        <p className="font-semibold">Revisa tu correo.</p>
        <p className="text-mute">{state.ok}</p>
        <Link href="/login" className={linkClass}><ArrowLeft aria-hidden className="size-4" /> Volver a iniciar sesión</Link>
      </div>
    );
  }

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">
        Email
        <input name="email" type="email" autoComplete="email" required className={inputClass} />
      </label>
      <Notice state={state} />
      <button className={buttonClass()} disabled={pending}>{pending ? "Enviando…" : "Enviar enlace"}</button>
      <Link href="/login" className={`${linkClass} justify-center`}><ArrowLeft aria-hidden className="size-4" /> Volver a iniciar sesión</Link>
    </form>
  );
}
