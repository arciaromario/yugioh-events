import { ImagePlus, Images } from "lucide-react";
import Link from "next/link";
import { Fab } from "@/components/Fab";
import { PostGrid } from "@/components/posts/PostGrid";
import { Empty, buttonClass } from "@/components/ui";
import { loadPlayerPosts } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/** Pestaña Publicaciones de tu perfil (RF-120): todas tus fotos y publicar una nueva. */
export default async function MisPublicacionesPage() {
  const { supabase, user } = await getSessionProfile();
  const { thumbs, total } = await loadPlayerPosts(supabase, user!.id, 300);
  return (
    <>
      <h1 className="sr-only">Mis publicaciones</h1>
      {total === 0 ? (
        <Empty icon={Images} title="Aún no has publicado fotos"
          action={<Link href="/publicaciones/nueva" className={buttonClass("primary")}><ImagePlus aria-hidden className="size-4" /> Publicar</Link>}>
          Comparte tu deck, tu mesa o tu última victoria.
        </Empty>
      ) : (
        <PostGrid thumbs={thumbs} label="Mis publicaciones" />
      )}
      <Fab href="/publicaciones/nueva" label="Publicar" icon={ImagePlus} />
    </>
  );
}
