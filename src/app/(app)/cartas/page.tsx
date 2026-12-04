import { CardsTabs } from "@/components/CardsTabs";
import { PageHeader } from "@/components/ui";
import { loadMyHoldings, type Holding } from "@/lib/collection";
import { getSessionProfile } from "@/lib/supabase/server";
import { searchCards } from "./actions";
import { CardBrowser } from "./CardBrowser";
import { parseFilters } from "./filters";

/** Buscador de cartas (RF-47, RF-48). La primera página llega ya renderizada desde el servidor. */
export default async function CartasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseFilters(await searchParams);
  const { supabase, user, profile } = await getSessionProfile();
  const [page, facets, sync, holdings] = await Promise.all([
    searchCards(filters),
    supabase.rpc("card_facets").then(({ data }) => (data ?? { archetypes: [] }) as { archetypes: string[] }),
    supabase.from("card_sync").select("card_count").eq("id", 1).maybeSingle().then(({ data }) => data?.card_count ?? 0),
    profile?.role === "admin" ? ({} as Record<number, Holding>) : loadMyHoldings(supabase, user?.id),
  ]);
  const values = Object.values(holdings);
  // Un admin no juega: sin carpeta, solo el buscador.
  const showFolder = Boolean(user) && profile?.role !== "admin";

  return (
    <>
      <PageHeader title="Cartas" />
      {showFolder && (
        <div className="mb-3">
          <CardsTabs active="buscar" counts={{ have: values.filter((h) => h.have).length, want: values.filter((h) => h.want).length, matches: 0 }} />
        </div>
      )}
      <CardBrowser initialFilters={filters} initialPage={page} archetypes={facets.archetypes} catalogSize={sync} holdings={holdings} />
    </>
  );
}
