import { Images } from "lucide-react";
import Link from "next/link";
import type { PostThumb } from "@/lib/posts";

/** Cuadrícula de miniaturas (perfil y «Descubre»). Cada una abre su publicación. */
export function PostGrid({ thumbs, label }: { thumbs: PostThumb[]; label: string }) {
  return (
    <ul aria-label={label} className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-xl">
      {thumbs.map((t) => (
        <li key={t.id}>
          <Link href={`/publicaciones/${t.id}`} className="relative block aspect-square bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.thumb} alt={t.alt || "Publicación"} loading="lazy" className="size-full object-cover" />
            {t.count > 1 && (
              <span className="absolute top-1.5 right-1.5 rounded bg-black/60 p-0.5 text-white">
                <Images aria-hidden className="size-3.5" />
                <span className="sr-only">{t.count} fotos</span>
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
