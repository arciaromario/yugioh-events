import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { PostCard } from "@/components/posts/PostCard";
import { loadComments, loadPost, loadShareTargets } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { Comments } from "./Comments";
import { PostMenu } from "./PostMenu";

/** Una publicación con sus comentarios (RF-127, RF-128, RF-130, RF-131). */
export default async function PublicacionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const post = await loadPost(supabase, id, user?.id ?? null);
  if (!post) notFound();
  const [comments, targets] = await Promise.all([
    loadComments(supabase, post.id, user?.id ?? null),
    user ? loadShareTargets(supabase, user.id) : [],
  ]);
  const isAuthor = post.author.id === user?.id;
  const isAdmin = profile?.role === "admin";

  return (
    <>
      <PageHeader title={`Publicación de ${post.author.alias}`} />
      <div className="flex flex-col gap-6">
        <PostCard post={post} shareTargets={targets} full
          headerAction={<PostMenu postId={post.id} isAuthor={isAuthor} />} />
        <Comments
          postId={post.id}
          comments={comments}
          viewerId={user?.id ?? null}
          canModerate={isAuthor || isAdmin}
          open={post.comments_enabled || isAuthor}
        />
      </div>
    </>
  );
}
