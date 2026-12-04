import { ChevronDown, ImagePlus, Images, UsersRound } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { Fab } from "@/components/Fab";
import { PostCard } from "@/components/posts/PostCard";
import { Empty, PageHeader, buttonClass, linkClass } from "@/components/ui";
import { loadFeed, loadShareTargets } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

/**
 * Publicaciones (RF-124, RF-126): las de todos los jugadores. Primero las tuyas y las de
 * quien sigues, luego las de los demás, cada grupo de la más nueva a la más antigua.
 */
export default async function PublicacionesPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const { pagina } = await searchParams;
  const page = Math.min(Math.max(Number.parseInt(pagina ?? "1", 10) || 1, 1), 500);
  const { supabase, user } = await getSessionProfile();
  const [feed, targets] = await Promise.all([
    loadFeed(supabase, user!.id, page),
    loadShareTargets(supabase, user!.id),
  ]);

  return (
    <>
      <PageHeader title="Publicaciones" />
      <div className="flex flex-col gap-8">
        {page === 1 && feed.posts.length === 0 && (
          <Empty icon={Images} title="Aún no hay publicaciones">
            Nadie ha publicado todavía. Sé el primero: comparte tu deck, tu mesa o tu última victoria.
          </Empty>
        )}

        {page === 1 && feed.following === 0 && feed.posts.length > 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-line bg-card p-4 text-sm">
            <UsersRound aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
            <p>
              Aún no sigues a nadie. Las fotos de los jugadores que sigas saldrán primero.{" "}
              <Link href="/ranking" className={linkClass}>Buscar jugadores</Link>
            </p>
          </div>
        )}

        {feed.posts.map((p, i) => {
          const prev = i === 0 ? feed.prevFollowed : feed.posts[i - 1].followed;
          const startsOthers = !p.followed && prev && feed.following > 0;
          return (
            <Fragment key={p.id}>
              {startsOthers && (
                <div className="flex flex-col gap-1 border-t border-line pt-6">
                  <h2 className="font-display text-xl font-bold tracking-tight">Más publicaciones</h2>
                  <p className="text-sm text-mute">De jugadores que aún no sigues.</p>
                </div>
              )}
              <PostCard post={p} shareTargets={targets} />
            </Fragment>
          );
        })}

        {feed.more && (
          <Link href={`/publicaciones?pagina=${page + 1}`} className={`${buttonClass("secondary")} self-center`}>
            <ChevronDown aria-hidden className="size-4" /> Ver más
          </Link>
        )}
        {page > 1 && !feed.more && (
          <p className="text-center text-sm text-mute">
            No hay más publicaciones. <Link href="/publicaciones" className={linkClass}>Volver a las recientes</Link>
          </p>
        )}
      </div>
      <Fab href="/publicaciones/nueva" label="Publicar" icon={ImagePlus} />
    </>
  );
}
