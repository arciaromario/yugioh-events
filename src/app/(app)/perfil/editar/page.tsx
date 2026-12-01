import { LogOut, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { signOut } from "@/app/actions";
import { COVER_BLEED, CoverBack } from "@/components/ProfileCover";
import { buttonClass } from "@/components/ui";
import { getSessionProfile } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { AvatarUpload } from "./AvatarUpload";
import { ProfileForm } from "./ProfileForm";

/** Profile editing (RF-06, RF-07), separate from the statistics view. */
export default async function EditarPerfilPage() {
  const { user, profile } = await getSessionProfile();
  if (!user || !profile) notFound();
  const p = profile as Profile;

  return (
    <div className="flex flex-col gap-8">
      {/* The cover is the preview of your public profile and also the zone for changing the photo */}
      <div className={`relative ${COVER_BLEED}`}>
        <AvatarUpload userId={p.id} alias={p.alias} url={p.avatar_url} displayName={p.display_name} deck={p.favorite_deck} />
        <CoverBack href="/perfil" label="Mi perfil" />
      </div>

      <h1 className="-mt-2 font-display text-3xl font-bold tracking-tight">Editar perfil</h1>

      <section aria-labelledby="sec-publico" className="flex flex-col gap-5">
        <div>
          <h2 id="sec-publico" className="font-display text-xl font-bold tracking-tight">Perfil público</h2>
          <p className="text-sm text-mute">Lo ven todos los jugadores en el ranking, los torneos y tu perfil. La portada de arriba es como te ven.</p>
        </div>
        <ProfileForm profile={p} />
      </section>

      <section aria-labelledby="sec-cuenta" className="flex flex-col gap-4 border-t border-line pt-6">
        <div>
          <h2 id="sec-cuenta" className="font-display text-xl font-bold tracking-tight">Cuenta</h2>
          <p className="text-sm text-mute">Privado: solo lo ves tú.</p>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="text-mute">Email</dt>
          <dd className="truncate font-medium">{user.email}</dd>
          <dt className="text-mute">Rol</dt>
          <dd className="font-medium">{p.role === "admin" ? "Administrador" : "Jugador"}</dd>
        </dl>
        {p.role === "admin" && (
          <Link href="/admin/usuarios" className={`${buttonClass("secondary")} w-full sm:w-auto`}>
            <UsersRound aria-hidden className="size-4" /> Gestionar usuarios
          </Link>
        )}
        <form action={signOut}>
          <button className={`${buttonClass("secondary")} w-full sm:w-auto`}>
            <LogOut aria-hidden className="size-4" /> Cerrar sesión
          </button>
        </form>
      </section>
    </div>
  );
}
