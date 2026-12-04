import { Clapperboard, ImagePlus, Images } from "lucide-react";
import Link from "next/link";
import { Fab } from "@/components/Fab";
import { FeedList } from "@/components/feed/FeedList";
import { SuggestedPlayers } from "@/components/feed/SuggestedPlayers";
import { Empty, PageHeader, buttonClass } from "@/components/ui";
import { loadFeed, loadShareTargets, loadSuggestions } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/** Por debajo de esta cifra de seguidos, el feed propone a quién seguir. */
const FEW_FOLLOWS = 5;

/**
 * Publicaciones (RF-124, RF-126): las de todos los jugadores. Primero las tuyas y las de
 * quien sigues, luego las de los demás, cada grupo de la más nueva a la más antigua. Las
 * páginas siguientes se cargan solas al bajar; si sigues a poca gente, propone a quién seguir.
 */
export default async function PublicacionesPage() {
  const { supabase, user } = await getSessionProfile();
  const since = new Date().toISOString();
  const [feed, targets] = await Promise.all([
    loadFeed(supabase, user!.id, 1),
    loadShareTargets(supabase, user!.id),
  ]);
  const suggestions = feed.following < FEW_FOLLOWS ? await loadSuggestions(supabase) : [];
  const title = feed.following === 0 ? "Empieza a seguir a jugadores" : "A quién seguir";

  return (
    <>
      <PageHeader title="Publicaciones" action={feed.posts.length > 0 && (
        <Link href="/publicaciones/reels" className={buttonClass("secondary")}>
          <Clapperboard aria-hidden className="size-4" /> Pantalla completa
        </Link>
      )} />
      <div className="flex flex-col gap-8">
        {feed.posts.length === 0 && (
          <Empty icon={Images} title="Aún no hay publicaciones">
            Nadie ha publicado todavía. Sé el primero: comparte tu deck, tu mesa o tu última victoria.
          </Empty>
        )}
        <SuggestedPlayers people={suggestions} title={title} />
        <FeedList initial={feed} targets={targets} since={since} />
      </div>
      <Fab href="/publicaciones/nueva" label="Publicar" icon={ImagePlus} />
    </>
  );
}
