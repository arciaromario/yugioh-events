import { Bookmark } from "lucide-react";
import Link from "next/link";
import { PostGrid } from "@/components/posts/PostGrid";
import { Empty, buttonClass } from "@/components/ui";
import { loadSavedPosts } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/** Guardadas (RF-141): las publicaciones que marcaste. Solo las ves tú. */
export default async function GuardadasPage() {
  const { supabase, user } = await getSessionProfile();
  const thumbs = await loadSavedPosts(supabase, user!.id);
  return (
    <>
      <h1 className="sr-only">Guardadas</h1>
      {thumbs.length === 0 ? (
        <Empty icon={Bookmark} title="Aún no has guardado nada"
          action={<Link href="/publicaciones" className={buttonClass("secondary")}>Ver publicaciones</Link>}>
          Toca el marcador de una publicación para tenerla aquí. Solo tú ves lo que guardas.
        </Empty>
      ) : (
        <>
          <p className="mb-3 text-sm text-mute">Solo tú ves lo que guardas.</p>
          <PostGrid thumbs={thumbs} label="Publicaciones guardadas" />
        </>
      )}
    </>
  );
}
