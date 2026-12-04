import { Images } from "lucide-react";
import { notFound } from "next/navigation";
import { PostGrid } from "@/components/posts/PostGrid";
import { Empty } from "@/components/ui";
import { loadPlayerPosts } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/** Pestaña Publicaciones del perfil de un jugador (RF-120): todas sus fotos. */
export default async function PublicacionesJugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase } = await getSessionProfile();
  const { data: player } = await supabase.from("profiles").select("id, alias").eq("alias", decodeURIComponent(alias)).maybeSingle();
  if (!player) notFound();
  const { thumbs, total } = await loadPlayerPosts(supabase, player.id, 300);
  return (
    <>
      <h1 className="sr-only">Publicaciones de {player.alias}</h1>
      {total === 0 ? (
        <Empty icon={Images}>{player.alias} aún no ha publicado fotos.</Empty>
      ) : (
        <PostGrid thumbs={thumbs} label={`Publicaciones de ${player.alias}`} />
      )}
    </>
  );
}
