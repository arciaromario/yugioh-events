import { Layers, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Empty, PageHeader, inputClass } from "@/components/ui";
import { cardImage } from "@/lib/cards";
import { loadHistoricRanking } from "@/lib/ranking";
import { createClient } from "@/lib/supabase/server";

interface Row { id: string; alias: string; display_name: string | null; avatar_url: string | null; elo: number; favorite_deck: string | null }
interface DeckRow { owner_id: string; name: string; cover: { image_ids: number[] } | null }

/** Lista de jugadores con buscador por alias (RF-09). */
export default async function JugadoresPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim().slice(0, 24);
  const supabase = await createClient();

  let query = supabase
    .from("profiles")
    .select("id, alias, display_name, avatar_url, elo, favorite_deck")
    .eq("is_active", true)
    .neq("role", "admin") // el admin no juega (RF-114)
    .order("alias");
  if (term) query = query.ilike("alias", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
  const { data } = await query.limit(100);
  const players = (data ?? []) as Row[];

  // Portadas de los decks de cada jugador (RF-57), de la más reciente a la más antigua.
  // y su puesto en el ranking histórico (solo quien tiene las partidas mínimas).
  const [{ data: deckData }, ranking] = players.length
    ? await Promise.all([
        supabase.from("decks").select("owner_id, name, cover:cards!decks_cover_card_id_fkey(image_ids)")
          .in("owner_id", players.map((p) => p.id)).order("updated_at", { ascending: false }),
        loadHistoricRanking(supabase),
      ])
    : [{ data: [] }, []];
  const rankBy = new Map(ranking.map((r) => [r.player.id, r]));
  const decksBy = new Map<string, { name: string; image: number }[]>();
  for (const d of (deckData ?? []) as unknown as DeckRow[]) {
    const image = d.cover?.image_ids[0];
    if (!image) continue;
    decksBy.set(d.owner_id, [...(decksBy.get(d.owner_id) ?? []), { name: d.name, image }]);
  }

  return (
    <>
      <PageHeader title="Jugadores" />
      <form role="search" className="mb-4">
        <label htmlFor="q" className="sr-only">Buscar por alias</label>
        <input id="q" name="q" type="search" defaultValue={term} placeholder="Buscar por alias…"
          autoComplete="off" className={inputClass} />
      </form>
      {players.length === 0 ? (
        <Empty>{term ? `Nadie con un alias que contenga “${term}”.` : "Aún no hay jugadores."}</Empty>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {players.map((p) => (
            <li key={p.id}>
              <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className="flex items-center gap-3 px-4 py-3">
                <Avatar alias={p.alias} url={p.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {p.alias}
                    {p.display_name && <span className="font-normal text-mute"> · {p.display_name}</span>}
                  </span>
                  <PlayerDeck favorite={p.favorite_deck} latest={decksBy.get(p.id)?.[0]?.name} />
                </span>
                <DeckCovers decks={decksBy.get(p.id) ?? []} />
                <EloCell elo={p.elo} rank={rankBy.get(p.id)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Con qué juega: el deck favorito de su perfil o, si no lo ha puesto, su deck más
 * reciente. Sin ninguno de los dos no muestra nada.
 */
function PlayerDeck({ favorite, latest }: { favorite: string | null; latest?: string }) {
  const deck = favorite?.trim() || latest;
  if (!deck) return null;
  return (
    <span className="flex min-w-0 items-center gap-1 text-xs text-mute">
      <Layers aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">Juega con </span>
      <span className="truncate">{deck}</span>
    </span>
  );
}

/** Elo con su puesto en el ranking debajo (el top 3 en oro) y lo que movió en su último torneo. */
function EloCell({ elo, rank }: { elo: number; rank?: { position: number; lastDelta: number | null } }) {
  const delta = rank?.lastDelta ?? null;
  return (
    <span className="flex min-w-14 shrink-0 flex-col items-end leading-tight">
      <span className="font-display text-lg font-bold tabular-nums"><span className="sr-only">Elo </span>{elo}</span>
      <span className="flex items-center gap-1 text-xs font-semibold tabular-nums">
        {delta !== null && delta !== 0 && (
          delta > 0
            ? <TrendingUp aria-label={`Subió ${delta} en su último torneo`} className="size-3.5 text-ok" />
            : <TrendingDown aria-label={`Bajó ${-delta} en su último torneo`} className="size-3.5 text-danger" />
        )}
        {rank ? (
          <span className={rank.position <= 3 ? "text-gold" : "text-mute"}>
            <span className="sr-only">Puesto </span>#{rank.position}
          </span>
        ) : (
          <span className="whitespace-nowrap font-normal text-mute">Sin ranking</span>
        )}
      </span>
    </span>
  );
}

/** Las portadas de sus decks, en abanico, como cartas en la mano. */
function DeckCovers({ decks }: { decks: { name: string; image: number }[] }) {
  if (decks.length === 0) return null;
  const tilt = ["-rotate-6", "rotate-0", "rotate-6"];
  return (
    <span className="flex shrink-0 items-center" title={decks.map((d) => d.name).join(" · ")}>
      <span className="sr-only">Decks: {decks.map((d) => d.name).join(", ")}.</span>
      {decks.map((d, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={d.name + i}
          src={cardImage(d.image)}
          alt=""
          className={`h-10 w-7 rounded-[3px] border border-line bg-card object-cover shadow-sm ${i > 0 ? "-ml-3" : ""} ${decks.length > 1 ? tilt[i] : ""}`}
        />
      ))}
    </span>
  );
}
