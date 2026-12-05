import { Layers } from "lucide-react";
import Link from "next/link";
import { SectionTabs } from "@/app/(app)/ranking/SectionTabs";
import { Avatar } from "@/components/Avatar";
import { SuggestedPlayers } from "@/components/feed/SuggestedPlayers";
import { FollowButton } from "@/components/FollowButton";
import { PlanBadge } from "@/components/PlanBadge";
import { Empty, inputClass } from "@/components/ui";
import { cardImage } from "@/lib/cards";
import { loadBadges } from "@/lib/plans";
import { loadSuggestions } from "@/lib/posts";
import { getSessionProfile } from "@/lib/supabase/server";

interface Row { id: string; alias: string; display_name: string | null; avatar_url: string | null; elo: number; favorite_deck: string | null }
interface DeckRow { owner_id: string; name: string; cover: { image_ids: number[] } | null }

/**
 * Jugadores (RF-09): la comunidad. Buscador por alias, «Todos» o «Siguiendo», a quién
 * seguir y, en cada jugador, con qué juega y el botón Seguir. El puesto y la variación
 * de Elo están en la pestaña Ranking.
 */
export default async function JugadoresPage({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string }> }) {
  const { q = "", ver } = await searchParams;
  const term = q.trim().slice(0, 24);
  const onlyFollowing = ver === "siguiendo";
  const { supabase, user } = await getSessionProfile();

  const { data: followData } = user
    ? await supabase.from("follows").select("followee_id").eq("follower_id", user.id)
    : { data: [] as { followee_id: string }[] };
  const following = new Set((followData ?? []).map((f) => f.followee_id));

  let query = supabase
    .from("profiles")
    .select("id, alias, display_name, avatar_url, elo, favorite_deck")
    .eq("is_active", true)
    .neq("role", "admin") // el admin no juega (RF-114)
    .order("alias");
  if (term) query = query.ilike("alias", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
  if (onlyFollowing) query = query.in("id", [...following]);
  const { data } = await query.limit(100);
  const players = (data ?? []) as Row[];

  // Portadas de los decks de cada jugador (RF-57), de la más reciente a la más antigua.
  const [{ data: deckData }, badges, suggestions] = await Promise.all([
    players.length
      ? supabase.from("decks").select("owner_id, name, cover:cards!decks_cover_card_id_fkey(image_ids)")
        .in("owner_id", players.map((p) => p.id)).order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    loadBadges(supabase, players.map((p) => p.id)),
    // Solo con muchos jugadores y mientras sigues a pocos: en un grupo pequeño repetiría la lista.
    !term && !onlyFollowing && players.length > 12 && following.size < 5 ? loadSuggestions(supabase) : Promise.resolve([]),
  ]);
  const decksBy = new Map<string, { name: string; image: number }[]>();
  for (const d of (deckData ?? []) as unknown as DeckRow[]) {
    const image = d.cover?.image_ids[0];
    if (!image) continue;
    decksBy.set(d.owner_id, [...(decksBy.get(d.owner_id) ?? []), { name: d.name, image }]);
  }
  const filterHref = (f: string | null) => {
    const params = new URLSearchParams();
    if (term) params.set("q", term);
    if (f) params.set("ver", f);
    const qs = params.toString();
    return qs ? `/jugadores?${qs}` : "/jugadores";
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">Jugadores</h1>
      <SectionTabs active="jugadores" />

      <form role="search" className="flex flex-col gap-3">
        <label htmlFor="q" className="sr-only">Buscar por alias</label>
        <input id="q" name="q" type="search" defaultValue={term} placeholder="Buscar por alias…"
          autoComplete="off" className={inputClass} />
        {onlyFollowing && <input type="hidden" name="ver" value="siguiendo" />}
        <div role="group" aria-label="Qué jugadores ver" className="flex gap-2">
          {[{ key: null, label: "Todos" }, { key: "siguiendo", label: `Siguiendo${following.size ? ` · ${following.size}` : ""}` }].map((f) => {
            const on = (f.key === "siguiendo") === onlyFollowing;
            return (
              <Link key={f.label} href={filterHref(f.key)} aria-current={on ? "true" : undefined} scroll={false}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold ${
                  on ? "border-brand bg-brand/10 text-brand" : "border-line text-mute hover:text-ink"
                }`}>
                {f.label}
              </Link>
            );
          })}
        </div>
      </form>

      <SuggestedPlayers people={suggestions} title="A quién seguir" />

      {players.length === 0 ? (
        <Empty>
          {term ? `Nadie con un alias que contenga “${term}”.`
            : onlyFollowing ? "Aún no sigues a nadie. Toca «Seguir» en un jugador para ver aquí sus novedades."
              : "Aún no hay jugadores."}
        </Empty>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {players.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
              <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                <Avatar alias={p.alias} url={p.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 font-semibold">
                    <span className="truncate">{p.alias}</span>
                    <PlanBadge badge={badges.get(p.id)} />
                  </span>
                  <PlayerDeck favorite={p.favorite_deck} latest={decksBy.get(p.id)?.[0]?.name} />
                  <span className="block text-xs text-mute tabular-nums">{p.elo} Elo</span>
                </span>
                <DeckCovers decks={decksBy.get(p.id) ?? []} />
              </Link>
              {user && p.id !== user.id
                ? <FollowButton quiet playerId={p.id} alias={p.alias} following={following.has(p.id)} />
                : <span className="w-[6.5rem] shrink-0 text-right text-xs text-mute">Tú</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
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
