import { Trophy, UsersRound } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Empty, PageHeader, linkClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

interface Row {
  id: string; alias: string; avatar_url: string | null; elo: number; matches_played: number; position: number; wins: number; titles: number;
}

export default async function RankingPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("ranking").select("*").order("elo", { ascending: false });
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader
        title="Ranking"
        action={<Link href="/jugadores" className={linkClass}><UsersRound aria-hidden className="size-4" /> Jugadores</Link>}
      />
      {rows.length === 0 ? (
        <Empty>Aún nadie tiene las partidas mínimas para entrar al ranking.</Empty>
      ) : (
        <ol className="divide-y divide-line rounded-xl border border-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/jugadores/${encodeURIComponent(r.alias)}`}
                className="grid grid-cols-[2rem_auto_1fr_auto] items-center gap-3 px-4 py-3">
              <span className={`font-display text-lg font-bold tabular-nums ${r.position <= 3 ? "text-gold" : "text-mute"}`}>
                {r.position}
              </span>
              <Avatar alias={r.alias} url={r.avatar_url} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{r.alias}</span>
                <span className="flex flex-wrap gap-x-2 text-xs text-mute">
                  <span className="whitespace-nowrap">{r.matches_played} partidas</span>
                  <span className="whitespace-nowrap">{Math.round((r.wins / Math.max(1, r.matches_played)) * 100)}% victorias</span>
                  {r.titles > 0 && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Trophy aria-hidden className="size-3.5 text-gold" />
                      {r.titles} {r.titles === 1 ? "título" : "títulos"}
                    </span>
                  )}
                </span>
              </span>
              <span className="font-display text-xl font-bold tabular-nums">{r.elo}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
