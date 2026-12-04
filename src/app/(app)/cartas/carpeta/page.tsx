import { ArrowLeftRight, FolderHeart, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { BanBadge } from "@/components/BanBadge";
import { CardsTabs, type CardsTab } from "@/components/CardsTabs";
import { CollectionControls } from "@/components/CollectionControls";
import { Empty, PageHeader, buttonClass } from "@/components/ui";
import { cardImage, displayName } from "@/lib/cards";
import {
  loadCollection, loadMatches, loadMyHoldings,
  type CollectionCard, type CollectionKind, type PlayerMatches,
} from "@/lib/collection";
import { getSessionProfile } from "@/lib/supabase/server";
import { AddToCollection } from "./AddToCollection";

/**
 * Mi carpeta (RF-99, RF-100): las cartas que tengo, las que busco y los cambios posibles
 * con otros jugadores. `?ver=busco` o `?ver=cambios` elige la pestaña.
 */
export default async function CarpetaPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const tab: CardsTab = ver === "busco" ? "busco" : ver === "cambios" ? "cambios" : "tengo";
  const kind: CollectionKind = tab === "busco" ? "want" : "have";
  const { supabase, user } = await getSessionProfile();
  if (!user) return null;

  const [holdings, list, matches] = await Promise.all([
    loadMyHoldings(supabase, user.id),
    tab === "cambios" ? Promise.resolve([]) : loadCollection(supabase, user.id, kind),
    loadMatches(supabase),
  ]);
  const values = Object.values(holdings);
  const counts = {
    have: values.filter((h) => h.have > 0).length,
    want: values.filter((h) => h.want > 0).length,
    matches: matches.length,
  };

  return (
    <>
      <PageHeader title="Mi carpeta" />
      <div className="flex flex-col gap-4">
        <CardsTabs active={tab} counts={counts} />

        {tab === "cambios" ? (
          <Matches matches={matches} wants={counts.want} haves={counts.have} />
        ) : (
          <>
            <AddToCollection kind={kind} holdings={holdings} />
            {list.length === 0 ? (
              <Empty icon={FolderHeart} title={kind === "have" ? "Aún no has marcado cartas" : "No buscas ninguna carta"}>
                {kind === "have"
                  ? "Añade las cartas que tienes, aquí arriba o desde la ficha de cada carta. Así otros jugadores sabrán a quién pedírselas."
                  : "Añade las cartas que te faltan. Te diremos quién las tiene; desde una receta puedes añadir de golpe todo lo que te falta."}
              </Empty>
            ) : (
              <section aria-label={kind === "have" ? "Cartas que tengo" : "Cartas que busco"} className="flex flex-col gap-2">
                <p className="text-sm text-mute tabular-nums">
                  {list.length} {list.length === 1 ? "carta" : "cartas"} · {list.reduce((n, e) => n + e.quantity, 0)} copias
                </p>
                <ul className="flex flex-col divide-y divide-line border-y border-line">
                  {list.map((e) => (
                    <li key={e.card.id} className="flex items-center gap-3 py-2">
                      <CardLink card={e.card} />
                      <CollectionControls
                        key={`${e.card.id}-${e.quantity}`}
                        cardId={e.card.id}
                        cardName={displayName(e.card)}
                        initial={holdings[e.card.id] ?? { have: 0, want: 0 }}
                        only={kind}
                        compact
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** Miniatura y nombre de la carta, con enlace a su ficha. */
function CardLink({ card, note }: { card: CollectionCard; note?: string }) {
  return (
    <Link href={`/cartas/${card.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 hover:text-brand">
      <span className="relative block aspect-[421/614] w-10 shrink-0 overflow-hidden rounded border border-line bg-card">
        {card.image_ids[0] && <Image src={cardImage(card.image_ids[0])} alt="" fill unoptimized className="object-cover" />}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-semibold leading-snug">{displayName(card)}</span>
        {note ? <span className="block text-xs text-mute">{note}</span> : <BanBadge status={card.ban_tcg} className="mt-0.5" />}
      </span>
    </Link>
  );
}

/** Cambios posibles con cada jugador (RF-100). */
function Matches({ matches, wants, haves }: { matches: PlayerMatches[]; wants: number; haves: number }) {
  if (matches.length === 0) {
    return (
      <Empty icon={ArrowLeftRight} title="Aún no hay cambios posibles"
        action={<Link href="/cartas" className={buttonClass("secondary")}><Search aria-hidden className="size-4" /> Buscar cartas</Link>}>
        {wants + haves === 0
          ? "Marca las cartas que tienes y las que buscas. Cuando otro jugador tenga una que buscas, o busque una que tienes, aparecerá aquí."
          : "Ningún jugador tiene lo que buscas ni busca lo que tienes por ahora. Cuantas más cartas marques, más cambios saldrán."}
      </Empty>
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {matches.map((m) => (
        <li key={m.player.id} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
          <Link href={`/jugadores/${encodeURIComponent(m.player.alias)}`} className="flex min-h-11 items-center gap-3 hover:text-brand">
            <Avatar alias={m.player.alias} url={m.player.avatar_url} size={36} />
            <span className="min-w-0 flex-1 truncate font-display text-lg font-bold">{m.player.alias}</span>
            {m.theyHave.length > 0 && m.theyWant.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-xs font-semibold text-ok">
                <ArrowLeftRight aria-hidden className="size-3" /> Cambio
              </span>
            )}
          </Link>
          {m.theyHave.length > 0 && (
            <MatchList title={`Te puede dar (${m.theyHave.length})`} items={m.theyHave.map((x) => ({
              card: x.card, note: `Tiene ${x.their_quantity} · buscas ${x.my_quantity}`,
            }))} />
          )}
          {m.theyWant.length > 0 && (
            <MatchList title={`Le puedes dar (${m.theyWant.length})`} items={m.theyWant.map((x) => ({
              card: x.card, note: `Busca ${x.their_quantity} · tienes ${x.my_quantity}`,
            }))} />
          )}
        </li>
      ))}
    </ul>
  );
}

function MatchList({ title, items }: { title: string; items: { card: CollectionCard; note: string }[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-mute">{title}</h3>
      <ul className="flex flex-col divide-y divide-line">
        {items.map((i) => <li key={i.card.id} className="flex"><CardLink card={i.card} note={i.note} /></li>)}
      </ul>
    </div>
  );
}
