import { Images } from "lucide-react";
import { notFound } from "next/navigation";
import { PostGrid } from "@/components/posts/PostGrid";
import { Empty, PageHeader } from "@/components/ui";
import { loadPlayerPosts } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/** Todas las publicaciones de un jugador (RF-120). */
export default async function PublicacionesJugadorPage({ params }: { params: Promise<{ alias: string }> }) {
  const { alias } = await params;
  const { supabase } = await getSessionProfile();
  const { data: player } = await supabase.from("profiles").select("id, alias").eq("alias", decodeURIComponent(alias)).maybeSingle();
  if (!player) notFound();
  const { thumbs, total } = await loadPlayerPosts(supabase, player.id, 300);
  return (
    <>
      <PageHeader title={`Publicaciones de ${player.alias}`} />
      <p className="mb-3 text-sm text-mute tabular-nums">{total === 1 ? "1 publicación" : `${total} publicaciones`}</p>
      {total === 0 ? (
        <Empty icon={Images}>{player.alias} aún no ha publicado fotos.</Empty>
      ) : (
        <PostGrid thumbs={thumbs} label={`Publicaciones de ${player.alias}`} />
      )}
    </>
  );
}
