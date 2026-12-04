import { ChevronRight, CircleAlert, CircleCheck, Layers } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { cardImage } from "@/lib/cards";
import { sizesLabel, type DeckSummary, type Legality } from "@/lib/decks";
import { recordLabel, type WLD } from "@/lib/social";

/** «Legal» en verde o «No legal» en rojo (RF-53). */
export function LegalBadge({ legality, className = "" }: { legality: Legality; className?: string }) {
  const Icon = legality.legal ? CircleCheck : CircleAlert;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${legality.legal ? "text-ok" : "text-danger"} ${className}`}>
      <Icon aria-hidden className="size-3.5" /> {legality.legal ? "Legal" : "No legal"}
    </span>
  );
}

/** Legalidad con los motivos, si no es legal (RF-53). */
export function LegalityPanel({ legality }: { legality: Legality }) {
  if (legality.legal) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-ok/40 bg-ok/5 px-3 py-2 text-sm">
        <LegalBadge legality={legality} /> <span className="text-mute">Cumple los tamaños y la banlist TCG.</span>
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2.5">
      <p className="flex items-center justify-between gap-2">
        <LegalBadge legality={legality} className="text-sm" />
        <span className="text-xs text-mute tabular-nums">
          {legality.reasons.length} {legality.reasons.length === 1 ? "cosa que arreglar" : "cosas que arreglar"}
        </span>
      </p>
      <ul className="mt-1.5 flex flex-col gap-1 pl-5 text-sm marker:text-danger list-disc">
        {legality.reasons.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  );
}

/** Fila de un deck en una lista: portada, nombre, tamaños y legalidad. */
export function DeckSummaryCard({ deck, record }: { deck: DeckSummary; record?: WLD }) {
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
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3">
          <LegalBadge legality={deck.legality} />
          {record && record.wins + record.losses + record.draws > 0 && (
            <span className="text-xs text-mute tabular-nums">{recordLabel(record)}</span>
          )}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
    </Link>
  );
}
