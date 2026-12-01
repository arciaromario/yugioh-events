"use client";

import { useActionState } from "react";
import { updateProfile } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/ui";
import type { Profile } from "@/lib/types";

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">Alias
        <input name="alias" defaultValue={profile.alias} required minLength={2} maxLength={24} className={inputClass} />
      </label>
      <label className="text-sm font-semibold">Nombre (opcional)
        <input name="display_name" defaultValue={profile.display_name ?? ""} className={inputClass} />
      </label>
      <label className="text-sm font-semibold">Deck favorito
        <input name="favorite_deck" defaultValue={profile.favorite_deck ?? ""} placeholder="Ej.: Snake-Eye" className={inputClass} />
      </label>
      <label className="text-sm font-semibold">Bio
        <textarea name="bio" defaultValue={profile.bio ?? ""} maxLength={280} rows={3} className={`${inputClass} py-2`} />
      </label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      <button className={buttonClass} disabled={pending}>Guardar perfil</button>
    </form>
  );
}
