import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import type { Suggestion } from "@/lib/posts";

/**
 * A quién seguir (RF-126), en una fila que se desplaza en horizontal: primero los jugadores
 * con los que más has jugado y después los mejores del ranking, cada uno con su motivo.
 */
export function SuggestedPlayers({ people, title }: { people: Suggestion[]; title: string }) {
  if (people.length === 0) return null;
  return (
    <section aria-labelledby="sec-sugeridos" className="flex flex-col gap-3">
      <h2 id="sec-sugeridos" className="font-display text-lg font-bold tracking-tight">{title}</h2>
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {people.map((p) => (
          <li key={p.id} className="flex w-36 shrink-0 snap-start flex-col items-center gap-2 rounded-xl border border-line bg-card p-3 text-center">
            <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className="flex min-w-0 flex-col items-center gap-1.5">
              <Avatar alias={p.alias} url={p.avatar_url} size={56} />
              <span className="w-full truncate font-semibold">{p.alias}</span>
              <span className="text-xs text-mute">
                {p.games > 0 ? `${p.games} ${p.games === 1 ? "partida" : "partidas"} contigo` : `N.º ${p.elo_rank} del ranking`}
              </span>
            </Link>
            <FollowButton playerId={p.id} alias={p.alias} following={false} />
          </li>
        ))}
      </ul>
    </section>
  );
}
