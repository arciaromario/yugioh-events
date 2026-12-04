import { ChevronDown, ImagePlus, Images, UsersRound } from "lucide-react";
import Link from "next/link";
import { Fab } from "@/components/Fab";
import { PostCard } from "@/components/posts/PostCard";
import { PostGrid } from "@/components/posts/PostGrid";
import { Empty, PageHeader, buttonClass, linkClass } from "@/components/ui";
import { loadDiscover, loadFeed, loadShareTargets } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/**
 * Publicaciones (RF-124, RF-126): las tuyas y las de quien sigues, de la más nueva a
 * la más antigua. Si aún no sigues a nadie, propone publicaciones recientes de otros.
 */
export default async function PublicacionesPage({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const { antes } = await searchParams;
  const before = antes && !Number.isNaN(Date.parse(antes)) ? antes : null;
  const { supabase, user } = await getSessionProfile();
  const [feed, targets, discover] = await Promise.all([
    loadFeed(supabase, user!.id, before),
    loadShareTargets(supabase, user!.id),
    before ? Promise.resolve([]) : loadDiscover(supabase, user!.id),
  ]);
  const onlyMine = feed.posts.every((p) => p.author.id === user!.id);

  return (
    <>
      <PageHeader title="Publicaciones" />
      <div className="flex flex-col gap-8">
        {feed.posts.length === 0 && !before && (
          feed.following === 0 ? (
            <Empty icon={UsersRound} title="Sigue a otros jugadores"
              action={<Link href="/ranking" className={buttonClass("secondary")}>Buscar jugadores</Link>}>
              Aquí verás las fotos que publican los jugadores que sigues. Entra en su perfil y pulsa «Seguir».
            </Empty>
          ) : (
            <Empty icon={Images} title="Aún no hay publicaciones">
              Los jugadores que sigues todavía no han publicado. Sé el primero: comparte tu deck, tu mesa o tu última victoria.
            </Empty>
          )
        )}

        {feed.posts.map((p) => <PostCard key={p.id} post={p} shareTargets={targets} />)}

        {feed.more && (
          <Link href={`/publicaciones?antes=${encodeURIComponent(feed.posts.at(-1)!.created_at)}`}
            className={`${buttonClass("secondary")} self-center`}>
            <ChevronDown aria-hidden className="size-4" /> Ver más antiguas
          </Link>
        )}
        {before && !feed.more && (
          <p className="text-center text-sm text-mute">
            No hay más publicaciones. <Link href="/publicaciones" className={linkClass}>Volver a las recientes</Link>
          </p>
        )}

        {onlyMine && discover.length > 0 && (
          <section aria-labelledby="descubre" className="flex flex-col gap-3">
            <div>
              <h2 id="descubre" className="font-display text-xl font-bold tracking-tight">Descubre</h2>
              <p className="text-sm text-mute">Lo último de jugadores que aún no sigues.</p>
            </div>
            <PostGrid thumbs={discover} label="Publicaciones recientes de otros jugadores" />
          </section>
        )}
      </div>
      <Fab href="/publicaciones/nueva" label="Publicar" icon={ImagePlus} />
    </>
  );
}
