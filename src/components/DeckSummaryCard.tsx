import { ChevronRight, CircleAlert, CircleCheck, Layers } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { cardImage } from "@/lib/cards";
import { sizesLabel, type DeckSummary, type Legality } from "@/lib/decks";

/** «Legal» en verde o «No legal» en rojo (RF-53). */
export function LegalBadge({ legality, className = "" }: { legality: Legality; className?: string }) {
  const Icon = legality.legal ? CircleCheck : CircleAlert;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${legality.legal ? "text-ok" : "text-danger"} ${className}`}>
      <Icon aria-hidden className="size-3.5" /> {legality.legal ? "Legal" : "No legal"}
    </span>
  );
}

/** Fila de un deck en una lista: portada, nombre, tamaños y legalidad. */
export function DeckSummaryCard({ deck }: { deck: DeckSummary }) {
  return (
    <Link href={`/decks/${deck.id}`} className="flex min-h-20 items-center gap-3 rounded-xl border border-line bg-card p-2 pr-3 hover:border-brand">
      <span className="relative block aspect-[421/614] w-12 shrink-0 overflow-hidden rounded-md border border-line bg-bg">
        {deck.cover_image_id ? (
          <Image src={cardImage(deck.cover_image_id)} alt="" fill unoptimized className="object-cover" />
        ) : (
          <Layers aria-hidden className="absolute inset-0 m-auto size-5 text-mute" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{deck.name}</span>
        <span className="block text-xs text-mute tabular-nums">{sizesLabel(deck.legality)}</span>
        <LegalBadge legality={deck.legality} className="mt-0.5" />
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
    </Link>
  );
}
