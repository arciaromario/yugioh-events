import { Flag } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { AreaHeader, Empty } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/datetime";
import { postImageUrl } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";
import { ReportActions, UnhideButton } from "./ReportActions";

const REASON: Record<string, string> = {
  spam: "Spam o publicidad", ofensivo: "Ofensivo o acoso", inapropiado: "Contenido inapropiado", otro: "Otro motivo",
};

type Who = { alias: string; avatar_url: string | null };
type ReportRow = {
  id: number; reason: string; created_at: string; post_id: string; comment_id: string | null;
  post: { caption: string | null; hidden_at: string | null; author: Who; photos: { position: number; thumb_path: string }[] } | null;
  comment: { body: string; deleted_at: string | null; author: Who } | null;
};

/**
 * Denuncias de publicaciones y comentarios (RF-137). Cada tarjeta agrupa las denuncias
 * del mismo contenido; resolver una las cierra todas y queda en la bitácora.
 */
export default async function DenunciasPage() {
  const { supabase } = await getSessionProfile();
  const [{ data }, { data: hidden }] = await Promise.all([
    supabase.from("content_reports")
      .select(`id, reason, created_at, post_id, comment_id,
        post:posts(caption, hidden_at, author:profiles!posts_author_id_fkey(alias, avatar_url), photos:post_photos(position, thumb_path)),
        comment:post_comments(body, deleted_at, author:profiles!post_comments_author_id_fkey(alias, avatar_url))`)
      .is("resolved_at", null).order("created_at"),
    supabase.from("posts").select("id, caption, hidden_at, author:profiles!posts_author_id_fkey(alias, avatar_url), photos:post_photos(position, thumb_path)")
      .not("hidden_at", "is", null).order("hidden_at", { ascending: false }).limit(20),
  ]);

  // Una tarjeta por contenido denunciado, con todos sus motivos.
  const groups = new Map<string, { first: ReportRow; reasons: Map<string, number> }>();
  for (const r of (data ?? []) as unknown as ReportRow[]) {
    const key = `${r.post_id}:${r.comment_id ?? ""}`;
    const g = groups.get(key) ?? { first: r, reasons: new Map() };
    g.reasons.set(r.reason, (g.reasons.get(r.reason) ?? 0) + 1);
    groups.set(key, g);
  }
  const hiddenPosts = (hidden ?? []) as unknown as (NonNullable<ReportRow["post"]> & { id: string })[];

  return (
    <div className="max-w-xl">
      <AreaHeader title="Denuncias">
        Publicaciones y comentarios que los jugadores han denunciado. Quien publicó no sabe quién le denunció.
      </AreaHeader>

      {groups.size === 0 ? (
        <Empty icon={Flag} title="Nada pendiente">No hay denuncias sin resolver.</Empty>
      ) : (
        <ul className="flex flex-col gap-4">
          {[...groups.values()].map(({ first: r, reasons }) => {
            const who = r.comment?.author ?? r.post?.author;
            const thumb = r.post?.photos.sort((a, b) => a.position - b.position)[0];
            return (
              <li key={r.id} className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold text-danger">{r.comment_id ? "Comentario" : "Publicación"}</span>
                  {[...reasons].map(([k, n]) => <span key={k}>{REASON[k] ?? k}{n > 1 && ` ×${n}`}</span>)}
                  <time dateTime={r.created_at} title={formatDateTime(r.created_at)} className="text-mute">{formatRelative(r.created_at)}</time>
                </p>
                <div className="flex gap-3">
                  {thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={postImageUrl(thumb.thumb_path)} alt="Foto denunciada" className="size-24 shrink-0 rounded-lg object-cover" />
                  )}
                  <div className="min-w-0 text-sm">
                    {who && (
                      <p className="mb-1 flex items-center gap-2 font-semibold">
                        <Avatar alias={who.alias} url={who.avatar_url} size={24} /> {who.alias}
                      </p>
                    )}
                    <p className="whitespace-pre-line break-words">
                      {r.comment ? r.comment.body : r.post?.caption || <span className="text-mute">Sin pie de foto</span>}
                    </p>
                  </div>
                </div>
                <ReportActions reportId={r.id} isComment={Boolean(r.comment_id)} />
              </li>
            );
          })}
        </ul>
      )}

      {hiddenPosts.length > 0 && (
        <section aria-labelledby="ocultas" className="mt-8 flex flex-col gap-3">
          <h2 id="ocultas" className="font-display text-xl font-bold tracking-tight">Publicaciones ocultas</h2>
          <ul className="flex flex-col gap-3">
            {hiddenPosts.map((p) => {
              const thumb = [...p.photos].sort((a, b) => a.position - b.position)[0];
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  {thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={postImageUrl(thumb.thumb_path)} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
                  )}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold">{p.author.alias}</p>
                    <p className="truncate text-mute">{p.caption || "Sin pie de foto"}</p>
                  </div>
                  <UnhideButton postId={p.id} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
