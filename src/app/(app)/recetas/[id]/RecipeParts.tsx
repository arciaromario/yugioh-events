import { History, Layers } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { BanBadge } from "@/components/BanBadge";
import { CardArt } from "@/components/DeckCover";
import { COVER_BLEED, COVER_FRAME } from "@/components/ProfileCover";
import { cardImage, displayName, statValue, typeLine } from "@/lib/cards";
import type { DeckCard, DeckEntry } from "@/lib/decks";
import { groupByKind, type Zone } from "@/lib/domain/decks";
import {
  OPENING_HAND, changeCounts, formatPercent, kindSplit, levelCurve, openingOdds, parseGuide,
  type GuideBlock, type Inline, type VersionChange,
} from "@/lib/domain/recipes";
import { formatDate } from "@/lib/datetime";
import type { RecipeVersion } from "@/lib/recipes";

const ZONE_LABEL: Record<Zone, string> = { main: "Main", extra: "Extra", side: "Side" };
const KIND_TITLE = { monster: "Monstruos", spell: "Mágicas", trap: "Trampas" } as const;

/** Portada de la receta: la ilustración de su carta, el título y el autor. */
export function RecipeCover({ title, imageId, author }: { title: string; imageId: number | null; author: string }) {
  return (
    <header className={`${COVER_BLEED} ${COVER_FRAME} !aspect-[4/3]`}>
      {imageId ? (
        <CardArt imageId={imageId} />
      ) : (
        <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-logo-night pb-16">
          <Layers className="size-16 text-white/40" />
        </span>
      )}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
      <div className="relative px-4 pb-5">
        <h1 className="font-logo text-4xl font-bold tracking-tight text-balance [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">{title}</h1>
        <p className="mt-1 text-white/90">
          Receta de{" "}
          <Link href={`/jugadores/${encodeURIComponent(author)}`} className="font-semibold underline decoration-white/50 underline-offset-2 hover:decoration-white">
            {author}
          </Link>
        </p>
      </div>
    </header>
  );
}

function InlineText({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.t === "bold" ? <strong key={i}>{p.v}</strong> : p.t === "italic" ? <em key={i}>{p.v}</em> : <span key={i}>{p.v}</span>,
  );
}

/** La guía del autor con su formato básico (RF-86). React escapa el texto: nunca hay HTML. */
export function Guide({ text }: { text: string }) {
  const blocks: GuideBlock[] = parseGuide(text);
  return (
    <section aria-labelledby="sec-guia" className="flex max-w-prose flex-col gap-3">
      <h2 id="sec-guia" className="font-display text-lg font-bold">Guía</h2>
      {blocks.map((b, i) =>
        b.type === "heading" ? (
          <h3 key={i} className="mt-1 font-semibold"><InlineText parts={b.text} /></h3>
        ) : b.type === "list" ? (
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5 marker:text-mute">
            {b.items.map((it, j) => <li key={j}><InlineText parts={it} /></li>)}
          </ul>
        ) : (
          <p key={i}><InlineText parts={b.text} /></p>
        ),
      )}
    </section>
  );
}

function CardRow({ e }: { e: DeckEntry }) {
  const name = displayName(e.card);
  const atk = statValue(e.card.atk);
  const meta = e.card.kind === "monster"
    ? [e.card.link_rating != null ? `Link ${e.card.link_rating}` : e.card.level != null ? `Nv ${e.card.level}` : null, atk != null ? `ATK ${atk}` : null].filter(Boolean).join(" · ")
    : typeLine(e.card);
  return (
    <li>
      <Link href={`/cartas/${e.card_id}`} className="flex items-center gap-3 p-2 hover:bg-card">
        <span className="relative block aspect-[421/614] w-10 shrink-0 overflow-hidden rounded border border-line bg-card">
          <Image src={cardImage(e.card.image_ids[0] ?? e.card_id)} alt="" fill unoptimized className="object-cover" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-mute">
            <span className="truncate">{meta}</span>
            <BanBadge status={e.card.ban_tcg} className="!px-1.5 !py-0" />
          </span>
        </span>
        <span className="shrink-0 font-display text-lg font-bold tabular-nums" aria-label={`${e.quantity} copias`}>×{e.quantity}</span>
      </Link>
    </li>
  );
}

/** Las tres zonas en solo lectura, agrupadas por tipo de carta. */
export function RecipeCards({ entries }: { entries: DeckEntry[] }) {
  return (
    <section aria-labelledby="sec-cartas" className="flex flex-col gap-4">
      <h2 id="sec-cartas" className="font-display text-lg font-bold">Cartas</h2>
      {(["main", "extra", "side"] as Zone[]).map((z) => {
        const inZone = entries.filter((e) => e.zone === z);
        if (!inZone.length) return null;
        const total = inZone.reduce((n, e) => n + e.quantity, 0);
        return (
          <details key={z} open={z === "main"} className="group flex flex-col gap-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold">
              {ZONE_LABEL[z]} <span className="text-sm text-mute tabular-nums">{total} cartas</span>
            </summary>
            <div className="flex flex-col gap-3">
              {groupByKind(inZone).map((g) => (
                <div key={g.kind} className="flex flex-col gap-1.5">
                  <h3 className="flex items-baseline justify-between text-sm font-semibold text-mute">
                    {KIND_TITLE[g.kind]} <span className="tabular-nums">{g.count}</span>
                  </h3>
                  <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                    {g.items.map((e) => <CardRow key={`${e.card_id}-${e.zone}`} e={e} />)}
                  </ul>
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </section>
  );
}

/**
 * Estadísticas del Main (RF-92): reparto por tipo, curva de niveles y probabilidad de
 * abrir cada carta en la mano inicial. Las barras llevan su cifra escrita al lado.
 */
export function RecipeStats({ entries }: { entries: DeckEntry[] }) {
  const main = entries.filter((e) => e.zone === "main");
  const size = main.reduce((n, e) => n + e.quantity, 0);
  if (!size) return null;
  const split = kindSplit(main);
  const curve = levelCurve(main);
  const peak = Math.max(1, ...curve.map((c) => c.count));
  // Cartas del Main agrupadas por número de copias: 3, 2 y 1.
  const byCopies = [3, 2, 1]
    .map((q) => ({ q, cards: main.filter((e) => e.quantity === q).map((e) => displayName(e.card)).sort((a, b) => a.localeCompare(b, "es")) }))
    .filter((g) => g.cards.length);

  return (
    <section aria-labelledby="sec-stats" className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-4">
      <h2 id="sec-stats" className="font-display text-lg font-bold">Estadísticas del Main</h2>

      <dl className="grid grid-cols-3 gap-2 text-center">
        {(["monster", "spell", "trap"] as const).map((k) => (
          <div key={k} className="rounded-xl border border-line bg-bg py-2">
            <dt className="text-xs text-mute">{KIND_TITLE[k]}</dt>
            <dd className="font-display text-xl font-bold tabular-nums">{split[k]}</dd>
            <dd className="text-xs text-mute tabular-nums">{formatPercent(split[k] / size)}</dd>
          </div>
        ))}
      </dl>

      {curve.length > 0 && (
        <figure className="flex flex-col gap-2">
          <figcaption className="text-sm font-semibold">Curva de niveles <span className="font-normal text-mute">(monstruos sin Link)</span></figcaption>
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Copias de monstruos por nivel</caption>
            <thead className="sr-only"><tr><th scope="col">Nivel</th><th scope="col">Copias</th></tr></thead>
            <tbody>
              {curve.map((c) => (
                <tr key={c.level}>
                  <th scope="row" className="w-14 py-0.5 pr-2 text-left font-normal text-mute">Nv {c.level}</th>
                  <td className="py-0.5">
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="block h-4 rounded-r-sm" style={{ width: `${(c.count / peak) * 80}%`, background: "var(--chart-1)" }} />
                      <span>{c.count}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Abrirla en la mano inicial</h3>
        <p className="text-xs text-mute">Probabilidad de robar al menos una copia en las {OPENING_HAND} primeras cartas de un Main de {size}.</p>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-bg">
          {byCopies.map((g) => (
            <li key={g.q} className="flex flex-col gap-0.5 p-3">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">{g.q} {g.q === 1 ? "copia" : "copias"}</span>
                <span className="font-display text-lg font-bold tabular-nums">{formatPercent(openingOdds(size, g.q))}</span>
              </span>
              <span className="text-xs text-mute">{g.cards.join(", ")}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Historial de versiones (RF-86) y qué cambió en la que se está viendo respecto a la anterior. */
export function VersionHistory({ recipeId, versions, viewing, current, changes, cards }: {
  recipeId: string;
  versions: RecipeVersion[];
  viewing: number;
  current: number;
  changes: VersionChange[] | null;
  cards: Map<number, DeckCard>;
}) {
  const counts = changes ? changeCounts(changes) : null;
  const name = (id: number) => { const c = cards.get(id); return c ? displayName(c) : `Carta ${id}`; };
  return (
    <section aria-labelledby="sec-versiones" className="flex flex-col gap-3">
      <h2 id="sec-versiones" className="flex items-center gap-2 font-display text-lg font-bold">
        <History aria-hidden className="size-5 text-brand" /> Versiones
      </h2>
      {changes && counts && (
        <div className="rounded-xl border border-line p-3 text-sm">
          <p className="font-semibold">
            Cambios de la v{viewing} respecto a la v{viewing - 1}:{" "}
            <span className="text-ok">+{counts.added}</span> <span className="text-danger">−{counts.removed}</span>
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {changes.map((c) => (
              <li key={`${c.zone}-${c.card_id}`} className="flex items-baseline gap-2">
                <span className={`w-8 shrink-0 text-right font-semibold tabular-nums ${c.delta > 0 ? "text-ok" : "text-danger"}`}>
                  {c.delta > 0 ? `+${c.delta}` : `−${-c.delta}`}
                </span>
                <span className="min-w-0">
                  <Link href={`/cartas/${c.card_id}`} className="underline decoration-line underline-offset-2 hover:decoration-brand">{name(c.card_id)}</Link>
                  <span className="text-mute"> · {ZONE_LABEL[c.zone]}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ol className="flex flex-col divide-y divide-line rounded-xl border border-line">
        {versions.map((v) => (
          <li key={v.version}>
            <Link
              href={v.version === current ? `/recetas/${recipeId}` : `/recetas/${recipeId}?v=${v.version}`}
              aria-current={v.version === viewing ? "page" : undefined}
              className={`flex min-h-11 items-center justify-between gap-2 px-3 text-sm ${v.version === viewing ? "font-semibold text-ink" : "text-brand hover:bg-card"}`}
            >
              <span>Versión {v.version}{v.version === current ? " (actual)" : ""}</span>
              <span className="text-mute tabular-nums">{formatDate(v.created_at)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
