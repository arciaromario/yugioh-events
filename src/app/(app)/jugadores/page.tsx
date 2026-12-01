import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { Empty, PageHeader, inputClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

interface Row { id: string; alias: string; display_name: string | null; avatar_url: string | null; elo: number; favorite_deck: string | null }

/** Lista de jugadores con buscador por alias (RF-09). */
export default async function JugadoresPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim().slice(0, 24);
  const supabase = await createClient();

  let query = supabase
    .from("profiles")
    .select("id, alias, display_name, avatar_url, elo, favorite_deck")
    .eq("is_active", true)
    .order("alias");
  if (term) query = query.ilike("alias", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
  const { data } = await query.limit(100);
  const players = (data ?? []) as Row[];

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
                  <span className="block truncate font-semibold">{p.alias}</span>
                  {(p.display_name || p.favorite_deck) && (
                    <span className="block truncate text-xs text-mute">
                      {[p.display_name, p.favorite_deck].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </span>
                <span className="font-display text-lg font-bold tabular-nums">{p.elo}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
