import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlayerProfile } from "@/components/PlayerProfile";
import { linkClass } from "@/components/ui";
import { loadPlayerProfile } from "@/lib/profile";
import { getSessionProfile } from "@/lib/supabase/server";

/** Perfil público de cualquier jugador (RF-08). */
export default async function JugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase, user } = await getSessionProfile();
  const data = await loadPlayerProfile(supabase, { alias: decodeURIComponent(alias) });
  if (!data) notFound();

  return (
    <>
      <nav aria-label="Navegación del perfil" className="mb-1 flex justify-between">
        <Link href="/jugadores" className={linkClass}><ArrowLeft aria-hidden className="size-4" /> Jugadores</Link>
        {data.profile.id === user?.id && <Link href="/perfil" className={linkClass}><Pencil aria-hidden className="size-4" /> Editar mi perfil</Link>}
      </nav>
      <PlayerProfile data={data} />
    </>
  );
}
