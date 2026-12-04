import { ChevronRight, Copy, Heart, Layers } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { LegalBadge } from "@/components/DeckSummaryCard";
import { TabBar } from "@/components/TabBar";
import { cardImage } from "@/lib/cards";
import type { RecipeSummary } from "@/lib/recipes";

/** Pestañas «Mis decks» | «Recetas» de la sección Decks. */
export function DecksTabs({ active }: { active: "decks" | "recetas" | "cartas" }) {
  return (
    <TabBar label="Decks" flush active={active} tabs={[
      { key: "decks", label: "Mis decks", href: "/decks" },
      { key: "recetas", label: "Recetas", href: "/recetas" },
      { key: "cartas", label: "Cartas", href: "/cartas" },
    ]} />
  );
}

/** Fila de una receta en el explorador (RF-87): portada, título, autor y cifras. */
export function RecipeSummaryCard({ recipe: r }: { recipe: RecipeSummary }) {
  return (
    <Link href={`/recetas/${r.id}`} className="flex min-h-20 items-center gap-3 rounded-xl border border-line bg-card p-2 pr-3 hover:border-brand">
      <span className="relative block aspect-[421/614] w-12 shrink-0 overflow-hidden rounded-md border border-line bg-bg">
        {r.cover_image_id ? (
          <Image src={cardImage(r.cover_image_id)} alt="" fill unoptimized className="object-cover" />
        ) : (
          <Layers aria-hidden className="absolute inset-0 m-auto size-5 text-mute" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{r.title}</span>
        <span className="block truncate text-xs text-mute">
          {r.archetype ? `${r.archetype} · ` : ""}de {r.author_alias}{r.version > 1 ? ` · v${r.version}` : ""}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-mute tabular-nums">
          <LegalBadge legality={r.legality} />
          <span className="inline-flex items-center gap-1"><Copy aria-hidden className="size-3.5" /> {r.copies}<span className="sr-only"> copias</span></span>
          <span className="inline-flex items-center gap-1"><Heart aria-hidden className="size-3.5" /> {r.likes}<span className="sr-only"> me gusta</span></span>
          {r.unpublished_at && <span className="font-semibold text-gold">Despublicada</span>}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
    </Link>
  );
}
