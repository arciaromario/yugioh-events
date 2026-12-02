/**
 * Sincroniza el catálogo de cartas (RF-45): YGOPRODeck da las cartas, estadísticas,
 * banlist e ilustraciones; YAML Yugi añade el nombre y el texto oficiales en español.
 *
 *   bun run cards:sync            # solo si YGOPRODeck tiene una versión nueva
 *   bun run cards:sync --force    # siempre
 *
 * Necesita NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY (clave secreta o service_role;
 * en local, SECRET_KEY de `bun run db:status`). Bun lee .env.local solo.
 * Hace una única llamada a cardinfo.php, como pide la guía de la API.
 */
import { createClient } from "@supabase/supabase-js";
import { indexSpanish, isTcgPlayable, toCardRow, type YamlYugiCard, type YgoCard } from "../src/lib/domain/cards";

const API = "https://db.ygoprodeck.com/api/v7";
const SPANISH = "https://dawnbrandbots.github.io/yaml-yugi/cards.json";
const HEADERS = { "User-Agent": "yugioh-events-sync/1.0", Accept: "application/json" };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const force = process.argv.includes("--force");
const db = createClient(url, key, { auth: { persistSession: false } });

async function getJson<T>(href: string): Promise<T> {
  const res = await fetch(href, { headers: HEADERS });
  if (!res.ok) throw new Error(`${href} respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

const [{ database_version: version }] = await getJson<{ database_version: string }[]>(`${API}/checkDBVer.php`);
const { data: state, error: stateError } = await db.from("card_sync").select("db_version").eq("id", 1).single();
if (stateError) throw stateError;
if (!force && state?.db_version === version) {
  console.log(`El catálogo ya está en la versión ${version}. Usa --force para repetir.`);
  process.exit(0);
}

console.log(`Descargando YGOPRODeck ${version} y los textos en español…`);
const [ygo, yaml] = await Promise.all([
  getJson<{ data: YgoCard[] }>(`${API}/cardinfo.php?misc=yes`),
  getJson<YamlYugiCard[]>(SPANISH).catch((e) => {
    console.warn(`Sin textos en español (${e instanceof Error ? e.message : e}); se sincroniza solo en inglés.`);
    return [] as YamlYugiCard[];
  }),
]);

const spanish = indexSpanish(yaml);
const rows = ygo.data.filter(isTcgPlayable).map((c) => ({ ...toCardRow(c, spanish), updated_at: new Date().toISOString() }));

const BATCH = 1000;
for (let i = 0; i < rows.length; i += BATCH) {
  const { error } = await db.from("cards").upsert(rows.slice(i, i + BATCH), { onConflict: "id" });
  if (error) throw error;
  process.stdout.write(`\r${Math.min(i + BATCH, rows.length)} / ${rows.length} cartas`);
}

const spanishCount = rows.filter((r) => r.name_es).length;
const { count } = await db.from("cards").select("id", { count: "exact", head: true });
const { error: syncError } = await db.from("card_sync").update({
  db_version: version, synced_at: new Date().toISOString(), card_count: count ?? rows.length, spanish_count: spanishCount,
}).eq("id", 1);
if (syncError) throw syncError;

console.log(`\nListo: ${rows.length} cartas TCG (${spanishCount} con nombre en español), versión ${version}.`);
