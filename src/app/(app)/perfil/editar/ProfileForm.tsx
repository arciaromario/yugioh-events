"use client";

import { useActionState, useState, type ReactNode } from "react";
import { updateProfile } from "@/app/actions";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import type { Profile } from "@/lib/types";
import { keepValues } from "@/components/forms";

const BIO_MAX = 280;

function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-sm font-semibold">{label}</label>
      {children}
      {hint && <p id={`${htmlFor}-hint`} className="text-xs text-mute">{hint}</p>}
    </div>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  const [bio, setBio] = useState(profile.bio ?? "");

  return (
    <form onSubmit={keepValues(action)} className="flex flex-col gap-4">
      <Field label="Alias" htmlFor="alias" hint="Único. Así apareces en el ranking y en los emparejamientos.">
        <input id="alias" name="alias" defaultValue={profile.alias} required minLength={2} maxLength={24}
          autoComplete="nickname" aria-describedby="alias-hint" className={inputClass} />
      </Field>
      <Field label="Nombre" htmlFor="display_name" hint="Opcional.">
        <input id="display_name" name="display_name" defaultValue={profile.display_name ?? ""} maxLength={60}
          autoComplete="name" aria-describedby="display_name-hint" className={inputClass} />
      </Field>
      <Field label="Deck favorito" htmlFor="favorite_deck">
        <input id="favorite_deck" name="favorite_deck" defaultValue={profile.favorite_deck ?? ""} maxLength={60}
          placeholder="Ej.: Snake-Eye" className={inputClass} />
      </Field>
      <Field label="Bio" htmlFor="bio" hint={`${bio.length}/${BIO_MAX} caracteres`}>
        <textarea id="bio" name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={BIO_MAX} rows={4}
          aria-describedby="bio-hint" className={`${inputClass} py-2`} />
      </Field>
      <Notice state={state} />
      <button className={`${buttonClass()} w-full sm:w-auto sm:self-start`} disabled={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  );
}
