import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { loadPost } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { EditPostForm } from "./EditPostForm";

/** Editar el pie de foto y los comentarios (RF-118). Las fotos no se cambian. */
export default async function EditarPublicacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const post = await loadPost(supabase, id, user?.id ?? null);
  if (!post || post.author.id !== user?.id) notFound();
  return (
    <>
      <PageHeader title="Editar publicación" />
      <EditPostForm id={post.id} caption={post.caption ?? ""} commentsEnabled={post.comments_enabled} />
    </>
  );
}
