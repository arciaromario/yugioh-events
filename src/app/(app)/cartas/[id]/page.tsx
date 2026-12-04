import { BookOpen, ExternalLink, FolderHeart, Maximize2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { BanBadge } from "@/components/BanBadge";
import { CollectionControls } from "@/components/CollectionControls";
import { Card as Panel, linkClass } from "@/components/ui";
import { ATTRIBUTE_LABEL, cardImage, displayName, statValue, typeLine, type Card } from "@/lib/cards";
import { loadHolders, loadMyHoldings, type CardHolder, type Holding } from "@/lib/collection";
import { getSessionProfile } from "@/lib/supabase/server";
import { AddToDeck } from "./AddToDeck";

/** Ficha de carta (RF-49): imagen, texto en español, estadísticas y banlist TCG. */
export default async function CartaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,10}$/.test(id)) notFound();
  const { supabase, user, profile } = await getSessionProfile();
  const { data } = await supabase.from("cards").select("*").eq("id", Number(id)).maybeSingle();
  if (!data) {
    // Passcode de una ilustración alternativa: lleva a la ficha principal.
    const { data: alt } = await supabase.from("cards").select("id").contains("image_ids", [Number(id)]).limit(1).maybeSingle();
    if (alt) redirect(`/cartas/${alt.id}`);
    notFound();
  }
  const card = data as Card;
  const isAdmin = profile?.role === "admin";
  const [{ data: myDecks }, holdings, holders] = await Promise.all([
    supabase.from("decks").select("id, name").eq("owner_id", user?.id ?? "").order("updated_at", { ascending: false }),
    isAdmin ? ({} as Record<number, Holding>) : loadMyHoldings(supabase, user?.id),
    loadHolders(supabase, card.id),
  ]);

  const isXyz = card.frame_type.startsWith("xyz");
  const stats: [string, string][] = [];
  if (card.kind === "monster") {
    if (card.link_rating != null) stats.push(["Link", String(card.link_rating)]);
    else if (card.level != null) stats.push([isXyz ? "Rango" : "Nivel", String(card.level)]);
    if (card.scale != null) stats.push(["Escala", String(card.scale)]);
    const atk = statValue(card.atk);
    const def = statValue(card.def);
    if (atk != null) stats.push(["ATK", atk]);
    if (def != null) stats.push(["DEF", def]);
  }
  const text = card.description_es ?? card.description;
  const imageId = card.image_ids[0] ?? card.id;

  return (
    <article className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
      <div className="relative mx-auto aspect-[421/614] w-full max-w-[17rem] shrink-0 overflow-hidden rounded-xl border border-line bg-card sm:mx-0">
        <Image src={cardImage(imageId, "big")} alt={displayName(card)} fill unoptimized priority className="object-cover" />
        <a
          href={cardImage(imageId, "big")}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-bg/90 text-ink shadow-sm hover:text-brand"
          aria-label="Abrir la imagen a tamaño completo"
        >
          <Maximize2 aria-hidden className="size-5" />
        </a>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-balance">{displayName(card)}</h1>
          {card.name_es && card.name_es !== card.name && <p lang="en" className="text-sm text-mute">{card.name}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-sm font-semibold">
              {[card.attribute ? ATTRIBUTE_LABEL[card.attribute] ?? card.attribute : null, typeLine(card)].filter(Boolean).join(" · ")}
            </span>
            {card.is_extra && <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-mute">Extra Deck</span>}
            <BanBadge status={card.ban_tcg} />
          </div>
        </header>

        {stats.length > 0 && (
          <dl
            className="grid gap-px overflow-hidden rounded-xl border border-line bg-line"
            style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
          >
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5 bg-card px-3 py-2">
                <dt className="text-xs font-semibold text-mute">{label}</dt>
                <dd className="font-display text-lg font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {card.link_markers && card.link_markers.length > 0 && (
          <p className="text-sm text-mute">
            <span className="font-semibold text-ink">Flechas Link:</span> {card.link_markers.map(markerLabel).join(", ")}
          </p>
        )}

        <Panel className="flex flex-col gap-3">
          <p lang={card.description_es ? "es" : "en"} className="max-w-prose whitespace-pre-line leading-relaxed">{text}</p>
          {card.description_es && (
            <details className="group text-sm">
              <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand">Texto original en inglés</summary>
              <p lang="en" className="max-w-prose whitespace-pre-line leading-relaxed text-mute">{card.description}</p>
            </details>
          )}
        </Panel>

        <AddToDeck cardId={card.id} isExtra={card.is_extra} decks={myDecks ?? []} />

        {/* Carpeta (RF-99) y quién la tiene o la busca (RF-100). Un admin no juega: no tiene carpeta. */}
        {user && !isAdmin && (
          <section aria-labelledby="sec-carpeta" className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
            <h2 id="sec-carpeta" className="flex items-center gap-2 font-display text-lg font-bold">
              <FolderHeart aria-hidden className="size-5 text-brand" /> Mi carpeta
            </h2>
            <CollectionControls cardId={card.id} cardName={displayName(card)} initial={holdings[card.id] ?? { have: 0, want: 0 }} />
            <Link href="/cartas/carpeta" className={`${linkClass} self-start`}>Ver mi carpeta</Link>
          </section>
        )}
        <Holders holders={holders} />

        <div className="flex flex-wrap gap-x-5">
          <Link href={`/recetas?carta=${card.id}`} className={linkClass}>
            <BookOpen aria-hidden className="size-4" /> Recetas con esta carta
          </Link>
          {card.archetype && (
            <Link href={`/cartas?arquetipo=${encodeURIComponent(card.archetype)}`} className={linkClass}>
              Más cartas de «{card.archetype}»
            </Link>
          )}
          {card.ygoprodeck_url && (
            <a href={card.ygoprodeck_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Ver en YGOPRODeck <ExternalLink aria-hidden className="size-4" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

const MARKERS: Record<string, string> = {
  Top: "arriba", Bottom: "abajo", Left: "izquierda", Right: "derecha",
  "Top-Left": "arriba a la izquierda", "Top-Right": "arriba a la derecha",
  "Bottom-Left": "abajo a la izquierda", "Bottom-Right": "abajo a la derecha",
};
const markerLabel = (m: string) => MARKERS[m] ?? m;

/** Otros jugadores que tienen o buscan esta carta (RF-100). */
function Holders({ holders }: { holders: CardHolder[] }) {
  if (!holders.length) return null;
  const groups: [string, CardHolder[]][] = [
    ["La tienen", holders.filter((h) => h.kind === "have")],
    ["La buscan", holders.filter((h) => h.kind === "want")],
  ];
  return (
    <section aria-label="Otros jugadores con esta carta" className="flex flex-col gap-3">
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <div key={title} className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-mute">{title} ({list.length})</h2>
          <ul className="flex flex-wrap gap-2">
            {list.map((h) => (
              <li key={h.player_id}>
                <Link href={`/jugadores/${encodeURIComponent(h.alias)}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-sm hover:border-brand">
                  <Avatar alias={h.alias} url={h.avatar_url} size={32} />
                  <span className="font-semibold">{h.alias}</span>
                  <span className="text-mute tabular-nums">×{h.quantity}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
