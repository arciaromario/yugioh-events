import { PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { searchCards } from "./actions";
import { CardBrowser } from "./CardBrowser";
import { parseFilters } from "./filters";

/** Buscador de cartas (RF-47, RF-48). La primera página llega ya renderizada desde el servidor. */
export default async function CartasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseFilters(await searchParams);
  const supabase = await createClient();
  const [page, facets, sync] = await Promise.all([
    searchCards(filters),
    supabase.rpc("card_facets").then(({ data }) => (data ?? { archetypes: [] }) as { archetypes: string[] }),
    supabase.from("card_sync").select("card_count").eq("id", 1).maybeSingle().then(({ data }) => data?.card_count ?? 0),
  ]);

  return (
    <>
      <PageHeader title="Cartas" />
      <CardBrowser initialFilters={filters} initialPage={page} archetypes={facets.archetypes} catalogSize={sync} />
    </>
  );
}
