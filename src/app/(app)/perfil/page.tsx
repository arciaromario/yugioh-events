import { notFound } from "next/navigation";
import { signOut } from "@/app/actions";
import { PlayerProfile } from "@/components/PlayerProfile";
import { Card } from "@/components/ui";
import { loadPlayerProfile } from "@/lib/profile";
import { getSessionProfile } from "@/lib/supabase/server";
import { AvatarUpload } from "./AvatarUpload";
import { ProfileForm } from "./ProfileForm";

/** Mi perfil: la vista pública (RF-08) más la edición (RF-06, RF-07). */
export default async function PerfilPage() {
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { id: user!.id });
  if (!data) notFound();

  return (
    <div className="flex flex-col gap-4">
      <PlayerProfile data={data} />
      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">Editar perfil</h2>
        <AvatarUpload userId={data.profile.id} alias={data.profile.alias} url={data.profile.avatar_url} />
        <div className="mt-4">
          <ProfileForm profile={data.profile} />
        </div>
      </Card>
      <form action={signOut}>
        <button className="min-h-11 w-full rounded-lg border border-line font-semibold text-mute">Cerrar sesión</button>
      </form>
    </div>
  );
}
