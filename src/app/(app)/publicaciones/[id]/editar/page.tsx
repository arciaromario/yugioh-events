import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { loadLinkOptions, loadPost } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { EditPostForm } from "./EditPostForm";

/** Editar el pie de foto, los comentarios (RF-118) y el vínculo (RF-119). Las fotos no se cambian. */
export default async function EditarPublicacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const post = await loadPost(supabase, id, user?.id ?? null);
  if (!post || post.author.id !== user?.id) notFound();
  const linkOptions = await loadLinkOptions(supabase, user.id);
  // El vínculo actual sale siempre, aunque la receta ya no esté publicada.
  if (post.tournament && !linkOptions.tournaments.some((t) => t.id === post.tournament!.id)) {
    linkOptions.tournaments.unshift({ ...post.tournament, starts_at: "" });
  }
  if (post.recipe && !linkOptions.recipes.some((r) => r.id === post.recipe!.id)) linkOptions.recipes.unshift(post.recipe);
  const link = post.tournament ? `t:${post.tournament.id}` : post.recipe ? `r:${post.recipe.id}` : "";
  return (
    <>
      <PageHeader title="Editar publicación" />
      <EditPostForm id={post.id} caption={post.caption ?? ""} commentsEnabled={post.comments_enabled}
        link={link} linkOptions={linkOptions} />
    </>
  );
}
