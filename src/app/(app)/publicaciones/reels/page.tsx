import { loadFeed } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { Reels } from "./Reels";

/** Modo reels (RF-140): las publicaciones del feed a pantalla completa. */
export default async function ReelsPage() {
  const { supabase, user } = await getSessionProfile();
  const feed = await loadFeed(supabase, user!.id, 1);
  return (
    <>
      <h1 className="sr-only">Publicaciones a pantalla completa</h1>
      <Reels initial={feed.posts} more={feed.more} />
    </>
  );
}
