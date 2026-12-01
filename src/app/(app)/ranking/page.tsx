import { Empty, PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

interface Row {
  id: string; alias: string; elo: number; matches_played: number; position: number; wins: number; titles: number;
}

export default async function RankingPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("ranking").select("*").order("elo", { ascending: false });
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title="Ranking" />
      {rows.length === 0 ? (
        <Empty>Aún nadie tiene las partidas mínimas para entrar al ranking.</Empty>
      ) : (
        <ol className="divide-y divide-line rounded-xl border border-line">
          {rows.map((r) => (
            <li key={r.id} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 px-4 py-3">
              <span className={`font-display text-lg font-bold tabular-nums ${r.position <= 3 ? "text-gold" : "text-mute"}`}>
                {r.position}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{r.alias}</span>
                <span className="text-xs text-mute">
                  {r.matches_played} partidas · {Math.round((r.wins / Math.max(1, r.matches_played)) * 100)}% victorias
                  {r.titles > 0 ? ` · 🏆 ${r.titles}` : ""}
                </span>
              </span>
              <span className="font-display text-xl font-bold tabular-nums">{r.elo}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
