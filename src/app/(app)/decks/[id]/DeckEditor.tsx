"use client";

import { ArrowLeftRight, Check, Copy, Download, ImagePlus, Minus, MoreHorizontal, Pencil, Plus, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { BanBadge } from "@/components/BanBadge";
import { LegalBadge } from "@/components/DeckSummaryCard";
import { FabButton } from "@/components/Fab";
import { keepValues } from "@/components/forms";
import { Empty, Notice, buttonClass, inputClass, linkClass } from "@/components/ui";
import { cardImage, displayName, statValue, typeLine, type Card } from "@/lib/cards";
import type { Deck, DeckEntry, Legality } from "@/lib/decks";
import { groupByKind, toYdk, type Zone } from "@/lib/domain/decks";
import { addCardToDeck, importYdk, moveDeckCard, setDeckCard, setDeckCover, type DeckChange } from "../actions";
import { AddCardsSheet } from "./AddCardsSheet";

const ZONE_LABEL: Record<Zone, string> = { main: "Main", extra: "Extra", side: "Side" };
const KIND_TITLE = { monster: "Monstruos", spell: "Mágicas", trap: "Trampas" } as const;

/**
 * Deck con sus tres zonas (RF-52, RF-54). Cada cambio se guarda en el servidor al
 * momento; la pantalla se adelanta y lo deshace si Postgres lo rechaza.
 */
export function DeckEditor({ deck, editable }: { deck: Deck; editable: boolean }) {
  const [entries, setEntries] = useState(deck.entries);
  const [legality, setLegality] = useState<Legality>(deck.legality);
  const [cover, setCover] = useState(deck.cover_card_id);
  const [zone, setZone] = useState<Zone>("main");
  const [error, setError] = useState<string>();
  const [sheet, setSheet] = useState(false);

  // Tras importar, el servidor manda el deck nuevo.
  useEffect(() => { setEntries(deck.entries); setLegality(deck.legality); }, [deck.entries, deck.legality]);

  const run = async (next: DeckEntry[], call: () => Promise<DeckChange>) => {
    const before = entries;
    setEntries(next);
    setError(undefined);
    const res = await call();
    if (res.error) { setEntries(before); setError(res.error); }
    else if (res.legality) setLegality(res.legality);
  };

  const bump = (list: DeckEntry[], card: DeckEntry["card"], z: Zone, delta: number) => {
    const found = list.find((e) => e.card_id === card.id && e.zone === z);
    if (!found) return delta > 0 ? [...list, { card_id: card.id, zone: z, quantity: delta, card }] : list;
    const q = found.quantity + delta;
    return q <= 0 ? list.filter((e) => e !== found) : list.map((e) => (e === found ? { ...e, quantity: q } : e));
  };

  const setQty = (e: DeckEntry, q: number) =>
    run(bump(entries, e.card, e.zone, q - e.quantity), () => setDeckCard(deck.id, e.card_id, e.zone, q));
  const move = (e: DeckEntry) => {
    const to: Zone = e.zone === "side" ? (e.card.is_extra ? "extra" : "main") : "side";
    run(bump(bump(entries, e.card, e.zone, -1), e.card, to, 1), () => moveDeckCard(deck.id, e.card_id, e.zone, to));
  };
  const add = (card: Card, side: boolean) => {
    const z: Zone = side ? "side" : card.is_extra ? "extra" : "main";
    run(bump(entries, card, z, 1), () => addCardToDeck(deck.id, card.id, side));
  };
  const chooseCover = async (cardId: number | null) => {
    const before = cover;
    setCover(cardId);
    const res = await setDeckCover(deck.id, cardId);
    if (res?.error) { setCover(before); setError(res.error); }
  };

  const inZone = entries.filter((e) => e.zone === zone);
  const copiesOf = (cardId: number) => entries.filter((e) => e.card_id === cardId).reduce((n, e) => n + e.quantity, 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h2 className="font-display text-2xl font-bold tracking-tight text-balance">{deck.name}</h2>
        {!editable && (
          <p className="text-sm text-mute">
            Deck de <Link href={`/jugadores/${encodeURIComponent(deck.owner.alias)}`} className="font-semibold text-brand">{deck.owner.alias}</Link>
          </p>
        )}
        {deck.description && <p className="max-w-prose whitespace-pre-line">{deck.description}</p>}
        {editable && (
          <Link href={`/decks/${deck.id}/editar`} className={`${linkClass} self-start`}>
            <Pencil aria-hidden className="size-4" /> Editar nombre o borrar
          </Link>
        )}
      </header>

      <Legal legality={legality} />

      <div role="group" aria-label="Zona del deck" className="grid grid-cols-3 gap-2">
        {(["main", "extra", "side"] as Zone[]).map((z) => (
          <button
            key={z}
            type="button"
            aria-pressed={zone === z}
            onClick={() => setZone(z)}
            className={`flex min-h-14 flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-colors ${
              zone === z ? "border-brand-solid bg-brand-solid text-on-brand" : "border-line bg-bg text-ink hover:border-brand"
            }`}
          >
            {ZONE_LABEL[z]}
            <span className="font-display text-lg leading-none tabular-nums">{legality[z]}</span>
          </button>
        ))}
      </div>

      {error && <Notice state={{ error }} />}

      {inZone.length === 0 ? (
        <Empty>
          {zone === "extra"
            ? "Sin cartas de Extra Deck. Las de Fusión, Sincronía, Xyz y Link vienen aquí solas."
            : zone === "side"
              ? "El Side está vacío. Úsalo para las cartas que cambias entre partidas."
              : editable ? "El Main está vacío. Pulsa «Añadir cartas» para empezar." : "El Main está vacío."}
        </Empty>
      ) : (
        groupByKind(inZone).map((g) => (
          <section key={g.kind} aria-labelledby={`g-${g.kind}`} className="flex flex-col gap-2">
            <h3 id={`g-${g.kind}`} className="flex items-baseline justify-between text-sm font-semibold text-mute">
              {KIND_TITLE[g.kind]} <span className="tabular-nums">{g.count}</span>
            </h3>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {g.items.map((e) => (
                <Row
                  key={`${e.card_id}-${e.zone}`}
                  entry={e}
                  editable={editable}
                  total={copiesOf(e.card_id)}
                  isCover={cover === e.card_id}
                  onQty={(q) => setQty(e, q)}
                  onMove={() => move(e)}
                  onCover={() => chooseCover(cover === e.card_id ? null : e.card_id)}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <Ydk deck={deck} entries={entries} editable={editable} />

      {editable && (
        <>
          <FabButton label="Añadir cartas" icon={Plus} onClick={() => setSheet(true)} haspopup="dialog" />
          <AddCardsSheet open={sheet} onClose={() => setSheet(false)} onAdd={add} copiesOf={copiesOf} legality={legality} saveError={error} />
        </>
      )}
    </div>
  );
}

function Legal({ legality }: { legality: Legality }) {
  if (legality.legal) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-ok/40 bg-ok/5 px-3 py-2 text-sm">
        <LegalBadge legality={legality} /> <span className="text-mute">Cumple los tamaños y la banlist TCG.</span>
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-danger/40 bg-danger/5 px-3 py-2">
      <LegalBadge legality={legality} className="text-sm" />
      <ul className="mt-1 list-disc pl-5 text-sm">
        {legality.reasons.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  );
}

function Row({ entry: e, editable, total, isCover, onQty, onMove, onCover }: {
  entry: DeckEntry; editable: boolean; total: number; isCover: boolean;
  onQty: (q: number) => void; onMove: () => void; onCover: () => void;
}) {
  const [more, setMore] = useState(false);
  const name = displayName(e.card);
  const atk = statValue(e.card.atk);
  const meta = e.card.kind === "monster"
    ? [e.card.link_rating != null ? `Link ${e.card.link_rating}` : e.card.level != null ? `Nv ${e.card.level}` : null, atk != null ? `ATK ${atk}` : null].filter(Boolean).join(" · ")
    : typeLine(e.card);
  const back = e.card.is_extra ? "Extra" : "Main";

  return (
    <li className="flex flex-col">
      <div className="flex items-center gap-3 p-2">
        <Link href={`/cartas/${e.card_id}`} className="relative block aspect-[421/614] w-10 shrink-0 overflow-hidden rounded border border-line bg-card">
          <Image src={cardImage(e.card.image_ids[0] ?? e.card_id)} alt="" fill unoptimized className="object-cover" />
          <span className="sr-only">Ver {name}</span>
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-mute">
            <span className="truncate">{meta}</span>
            <BanBadge status={e.card.ban_tcg} className="!px-1.5 !py-0" />
          </p>
        </div>
        {editable ? (
          <div className="flex shrink-0 items-center">
            <button type="button" onClick={() => onQty(e.quantity - 1)} className={stepper} aria-label={`Quitar una copia de ${name}`}>
              <Minus aria-hidden className="size-4" />
            </button>
            <span className="w-6 text-center font-display text-lg font-bold tabular-nums" aria-label={`${e.quantity} copias`}>{e.quantity}</span>
            <button type="button" onClick={() => onQty(e.quantity + 1)} disabled={total >= 3} className={stepper} aria-label={`Añadir una copia de ${name}`}>
              <Plus aria-hidden className="size-4" />
            </button>
            <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className={stepper} aria-label={`Más opciones de ${name}`}>
              <MoreHorizontal aria-hidden className="size-4" />
            </button>
          </div>
        ) : (
          <span className="shrink-0 font-display text-lg font-bold tabular-nums">×{e.quantity}</span>
        )}
      </div>
      {editable && more && (
        <div className="flex flex-wrap gap-2 px-2 pb-2">
          <button type="button" onClick={() => { onMove(); setMore(false); }} className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`}>
            <ArrowLeftRight aria-hidden className="size-4" /> {e.zone === "side" ? `Pasar 1 al ${back}` : "Pasar 1 al Side"}
          </button>
          <button type="button" onClick={() => { onCover(); setMore(false); }} className={`${buttonClass("secondary")} min-h-11 px-3 text-sm`}>
            <ImagePlus aria-hidden className="size-4" /> {isCover ? "Quitar de portada" : "Usar como portada"}
          </button>
        </div>
      )}
    </li>
  );
}

const stepper = "flex size-11 items-center justify-center rounded-lg text-brand hover:bg-card disabled:cursor-not-allowed disabled:text-mute disabled:opacity-40";

/** Exportar e importar en formato .ydk (RF-56). */
function Ydk({ deck, entries, editable }: { deck: Deck; entries: DeckEntry[]; editable: boolean }) {
  const [copied, setCopied] = useState(false);
  const [state, run, pending] = useActionState(importYdk.bind(null, deck.id), undefined);
  const ydk = toYdk(entries);
  const file = `${deck.name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "deck"}.ydk`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(ydk); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopied(false); }
  };

  return (
    <section aria-labelledby="sec-ydk" className="flex flex-col gap-3 border-t border-line pt-5">
      <h2 id="sec-ydk" className="font-display text-lg font-bold">Archivo .ydk</h2>
      <p className="text-sm text-mute">El formato de YGOPRODeck, EDOPro y Master Duel.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} disabled={entries.length === 0} className={buttonClass("secondary")}>
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />} {copied ? "Copiado" : "Copiar"}
        </button>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(ydk)}`}
          download={file}
          aria-disabled={entries.length === 0}
          className={`${buttonClass("secondary")} ${entries.length === 0 ? "pointer-events-none opacity-50" : ""}`}
        >
          <Download aria-hidden className="size-4" /> Descargar
        </a>
      </div>
      <span role="status" className="sr-only">{copied ? "Deck copiado" : ""}</span>
      {editable && (
        <details className="group">
          <summary className={`${linkClass} cursor-pointer`}><Upload aria-hidden className="size-4" /> Importar un .ydk</summary>
          <form onSubmit={keepValues(run)} className="mt-2 flex flex-col gap-2">
            <label htmlFor="ydk" className="text-sm text-mute">Pega el contenido del archivo. Sustituye todas las cartas de este deck.</label>
            <textarea id="ydk" name="ydk" rows={6} required spellCheck={false} placeholder={"#main\n46986414\n…\n#extra\n…\n!side\n…"} className={`${inputClass} py-2 font-mono text-sm`} />
            <Notice state={state} />
            <button className={`${buttonClass()} self-start`} disabled={pending}>{pending ? "Importando…" : "Importar y sustituir"}</button>
          </form>
        </details>
      )}
    </section>
  );
}
