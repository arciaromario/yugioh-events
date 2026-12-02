"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, getSessionProfile } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string } | undefined;

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Origen público de la app (para los enlaces de los correos). */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

// ── Autenticación (RF-01..03) ──
export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: text(form, "email"),
    password: text(form, "password"),
  });
  if (error) return { error: "Email o contraseña incorrectos" };
  redirect("/torneos");
}

/** Inicia el flujo OAuth con Google (RF-01). La cookie PKCE se guarda desde el cliente SSR. */
export async function signInWithGoogle(_: ActionState, form: FormData): Promise<ActionState> {
  void form; // El botón no envía campos; se mantiene la firma de useActionState.
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=/torneos` },
  });
  if (error || !data.url) {
    console.error("signInWithGoogle falló", { message: error?.message, hasUrl: Boolean(data.url) });
    return { error: "No se pudo conectar con Google. Inténtalo de nuevo." };
  }
  redirect(data.url);
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const alias = text(form, "alias");
  if (alias.length < 2) return { error: "El alias debe tener al menos 2 caracteres" };
  const { data, error } = await supabase.auth.signUp({
    email: text(form, "email"),
    password: text(form, "password"),
    options: { data: { alias }, emailRedirectTo: `${await origin()}/auth/callback?next=/torneos` },
  });
  if (error) return { error: error.message };
  if (!data.session) return { ok: "Revisa tu email para confirmar la cuenta." };
  redirect("/torneos");
}

// ── Recuperar contraseña (RF-03) ──
export async function requestPasswordReset(_: ActionState, form: FormData): Promise<ActionState> {
  const email = text(form, "email");
  if (!email.includes("@")) return { error: "Escribe un email válido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origin()}/auth/callback?next=/nueva-contrasena`,
  });
  // Solo merece la pena mostrar el error de demasiados intentos; el resto se responde igual
  // para no revelar qué emails tienen cuenta.
  if (error?.status === 429) return { error: "Has pedido demasiados enlaces. Espera un minuto e inténtalo de nuevo." };
  return { ok: `Si ${email} tiene una cuenta, te llegará un enlace en unos minutos. Caduca en 1 hora.` };
}

export async function updatePassword(_: ActionState, form: FormData): Promise<ActionState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 6) return { error: "La contraseña debe tener al menos 6 caracteres." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "Las contraseñas no coinciden." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.code === "same_password" ? "Usa una contraseña distinta de la anterior." : "El enlace ha caducado. Pide uno nuevo desde Recupera tu cuenta." };
  }
  await supabase.auth.signOut();
  redirect("/login?aviso=contrasena-cambiada");
}

// ── Gestión de usuarios (RF-04, RF-43) ──
async function adminOnly() {
  const { supabase, user, profile } = await getSessionProfile();
  if (profile?.role !== "admin" || !profile.is_active) throw new Error("Solo un admin puede gestionar usuarios");
  return { supabase, me: user!.id };
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionState> {
  try {
    const { supabase, me } = await adminOnly();
    if (userId === me) return { error: "No puedes desactivar tu propia cuenta." };
    const { error } = await supabase.from("profiles").update({ is_active: active }).eq("id", userId);
    if (error) return { error: "No se pudo actualizar la cuenta. Inténtalo de nuevo." };
    revalidatePath("/", "layout");
    return { ok: active ? "Cuenta reactivada." : "Cuenta desactivada." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function setUserRole(userId: string, role: "player" | "admin"): Promise<ActionState> {
  try {
    const { supabase, me } = await adminOnly();
    if (userId === me) return { error: "No puedes cambiar tu propio rol." };
    const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
    if (error) return { error: "No se pudo cambiar el rol. Inténtalo de nuevo." };
    revalidatePath("/", "layout");
    return { ok: role === "admin" ? "Ahora es administrador." : "Ahora es jugador." };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// ── Avisos (RF-11) ──
/** Marca como leídos todos los avisos del usuario. */
export async function markNotificationsRead(): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada" };
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id).is("read_at", null);
  if (error) return { error: "No se pudieron marcar los avisos como leídos." };
  revalidatePath("/", "layout");
  return { ok: "Avisos leídos." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ── Perfil (RF-07) ──
export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada" };
  const { error } = await supabase
    .from("profiles")
    .update({
      alias: text(form, "alias"),
      display_name: text(form, "display_name") || null,
      bio: text(form, "bio") || null,
      favorite_deck: text(form, "favorite_deck") || null,
    })
    .eq("id", user.id);
  if (error) return { error: error.code === "23505" ? "Ese alias ya existe" : error.message };
  revalidatePath("/", "layout"); // alias, nombre y deck aparecen en ranking, torneos y perfiles
  return { ok: "Cambios guardados." };
}

// ── Reserva de puestos (RF-22, RF-24) ──
export async function reserveSpot(tournamentId: string, deck: string | null): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reserve_spot", { p_tournament: tournamentId, p_deck: deck });
  if (error) return { error: error.message };
  revalidatePath(`/torneos/${tournamentId}`);
  return { ok: data === "waitlist" ? "Torneo lleno: estás en lista de espera" : "¡Puesto reservado!" };
}

export async function releaseSpot(tournamentId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("release_spot", { p_tournament: tournamentId });
  if (error) return { error: error.message };
  revalidatePath(`/torneos/${tournamentId}`);
  return { ok: "Has liberado tu puesto" };
}

// ── Resultados (RF-28, RF-29) ──
export async function reportResult(matchId: string, mine: number, theirs: number): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_result", {
    p_match: matchId, p_my_games: mine, p_their_games: theirs,
  });
  if (error) return { error: error.message };
  revalidatePath("/mi-partida");
  return { ok: "Resultado enviado." };
}

export async function confirmResult(matchId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_result", { p_match: matchId });
  if (error) return { error: error.message };
  revalidatePath("/mi-partida");
  return { ok: "Resultado confirmado. Elo actualizado." };
}

export async function disputeResult(matchId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("dispute_result", { p_match: matchId });
  if (error) return { error: error.message };
  revalidatePath("/mi-partida");
  return { ok: "Resultado disputado. Lo revisará el admin." };
}

// ── Admin: crear torneo (RF-10) ──
export async function createTournament(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") return { error: "Solo el admin puede crear torneos" };
  const publish = form.get("publish") === "on";
  const { data, error } = await supabase
    .from("tournaments")
    .insert({
      name: text(form, "name"),
      starts_at: text(form, "starts_at"), // ISO, convertido en el navegador
      location: text(form, "location") || null,
      game_format: text(form, "game_format"),
      best_of: Number(form.get("best_of")),
      capacity: Number(form.get("capacity")),
      registration_deadline: text(form, "registration_deadline"), // ISO, convertido en el navegador
      description: text(form, "description") || null,
      status: publish ? "published" : "draft",
      created_by: profile.id,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  revalidatePath("/torneos");
  redirect(`/torneos/${data.id}`);
}

// ── Cartas: búsqueda y caché (Extensión post-MVP) ──────────────────

// Tipos para la respuesta de YGOPRODeck API
type YGOProDeckCard = {
  id: number;
  name: string;
  type: string;
  desc: string;
  attribute?: string;
  level?: number;
  rank?: number;
  linkval?: number;
  scale?: number;
  atk?: number;
  def?: number;
  race?: string;
  archetype?: string;
  card_sets?: Array<{
    set_code: string;
    set_rarity: string;
  }>;
  card_images?: Array<{
    image_url: string;
  }>;
};

type YGOProDeckResponse = {
  data: YGOProDeckCard[];
};

// ── Cartas: búsqueda y caché (Extensión post-MVP) ──────────────────
// Error reportado por la búsqueda (para mostrar al usuario)
export type CardSearchError = {
  api?: string;
  local?: string;
};

export type CardSearchFilters = {
  query?: string;
  card_type?: "monster" | "spell" | "trap";
  monster_type?: "normal" | "effect" | "ritual" | "fusion" | "synchro" | "xyz" | "pendulum" | "link";
  attribute?: "dark" | "earth" | "fire" | "light" | "water" | "wind" | "divine";
  race?: string; // card_race enum values
  archetype?: string;
  level_min?: number;
  level_max?: number;
  rank_min?: number;
  rank_max?: number;
  link_min?: number;
  link_max?: number;
  atk_min?: number;
  atk_max?: number;
  def_min?: number;
  def_max?: number;
  limit?: number;
  offset?: number;
};

export type CardSearchResult = {
  id: string;
  name: string;
  card_type: string;
  monster_type: string | null;
  attribute: string | null;
  level: number | null;
  rank: number | null;
  link_rating: number | null;
  pendulum_scale: number | null;
  atk: number | null;
  def: number | null;
  race: string | null;
  archetype: string | null;
  description: string | null;
  set_code: string | null;
  rarity: string | null;
  image_url: string | null;
  source: "local" | "api";
};

function normalizeQuery(q: string): string {
  return q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchFromYGOProDeck(query: string): Promise<{ cards: CardSearchResult[]; error?: string }> {
  try {
    const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?name=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "YGO-Events/1.0",
        "Accept": "application/json",
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // 400 con "No card matching" no es un error: simplemente no hay resultados
      const isNotFound = res.status === 400 && body.includes("No card matching your query");
      if (isNotFound) {
        return { cards: [] };
      }
      return { cards: [], error: `YGOPRODeck respondió ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}` };
    }
    const data = (await res.json()) as YGOProDeckResponse;
    const cards = data.data ?? [];
    return {
      cards: cards.map((c: YGOProDeckCard) => ({
        id: crypto.randomUUID(), // temporal, se asigna UUID real al guardar
        name: c.name,
        card_type: c.type.toLowerCase().includes("monster") ? "monster" : c.type.toLowerCase().includes("spell") ? "spell" : "trap",
        monster_type: c.type?.toLowerCase().includes("xyz") ? "xyz" :
                      c.type?.toLowerCase().includes("synchro") ? "synchro" :
                      c.type?.toLowerCase().includes("fusion") ? "fusion" :
                      c.type?.toLowerCase().includes("ritual") ? "ritual" :
                      c.type?.toLowerCase().includes("pendulum") ? "pendulum" :
                      c.type?.toLowerCase().includes("link") ? "link" :
                      c.type?.toLowerCase().includes("effect") ? "effect" : "normal",
        attribute: c.attribute?.toLowerCase() ?? null,
        level: c.level ?? null,
        rank: c.rank ?? null,
        link_rating: c.linkval ?? null,
        pendulum_scale: c.scale ?? null,
        atk: c.atk ?? null,
        def: c.def ?? null,
        race: c.race?.toLowerCase() ?? null,
        archetype: c.archetype ?? null,
        description: c.desc ?? null,
        set_code: c.card_sets?.[0]?.set_code ?? null,
        rarity: c.card_sets?.[0]?.set_rarity ?? null,
        image_url: c.card_images?.[0]?.image_url ?? null,
        source: "api" as const,
      })),
    };
  } catch (e) {
    console.error("fetchFromYGOProDeck exception:", e);
    return { cards: [], error: e instanceof Error ? e.message : "Error consultando YGOPRODeck" };
  }
}

export async function testYGOProDeck(query: string = "Dark Magician"): Promise<{ status: number; body: string; error?: string }> {
  try {
    const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?name=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "YGO-Events/1.0",
        "Accept": "application/json",
      },
    });
    const body = await res.text();
    return { status: res.status, body: body.slice(0, 500) };
  } catch (e) {
    return { status: 0, body: "", error: e instanceof Error ? e.message : "Error" };
  }
}

async function saveCardsToCache(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>, cards: CardSearchResult[]): Promise<CardSearchResult[]> {
  if (cards.length === 0) return [];
  const normalized = cards.map(c => ({
    name: c.name,
    name_normalized: c.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(),
    card_type: c.card_type,
    monster_type: c.monster_type,
    attribute: c.attribute,
    level: c.level,
    rank: c.rank,
    link_rating: c.link_rating,
    pendulum_scale: c.pendulum_scale,
    atk: c.atk,
    def: c.def,
    race: c.race,
    archetype: c.archetype,
    description: c.description,
    set_code: c.set_code,
    rarity: c.rarity,
    image_url: c.image_url,
  }));
  const { data, error } = await supabase
    .from("cards")
    .upsert(normalized, { onConflict: "name" })
    .select();
  if (error) {
    console.error("Error guardando cartas en caché:", error);
    return cards; // devolvemos las originales aunque no se guardaran
  }
  return (data ?? []).map((d: CardSearchResult) => ({ ...d, source: "local" as const }));
}

export async function searchCards(filters: CardSearchFilters): Promise<{ cards: CardSearchResult[]; total: number; fromCache: boolean; apiError?: string }> {
  const supabase = await createClient();
  const {
    query,
    card_type,
    monster_type,
    attribute,
    race,
    archetype,
    level_min,
    level_max,
    rank_min,
    rank_max,
    link_min,
    link_max,
    atk_min,
    atk_max,
    def_min,
    def_max,
    limit = 20,
    offset = 0,
  } = filters;

  // 1. Búsqueda en BD local (ilike sobre nombre normalizado)
  let q = supabase.from("cards").select("*", { count: "exact" });

  if (query) {
    const norm = normalizeQuery(query);
    q = q.ilike("name_normalized", `%${norm}%`);
  }
  if (card_type) q = q.eq("card_type", card_type);
  if (monster_type) q = q.eq("monster_type", monster_type);
  if (attribute) q = q.eq("attribute", attribute);
  if (race) q = q.eq("race", race);
  if (archetype) q = q.ilike("archetype", `%${archetype}%`);
  if (level_min != null) q = q.gte("level", level_min);
  if (level_max != null) q = q.lte("level", level_max);
  if (rank_min != null) q = q.gte("rank", rank_min);
  if (rank_max != null) q = q.lte("rank", rank_max);
  if (link_min != null) q = q.gte("link_rating", link_min);
  if (link_max != null) q = q.lte("link_rating", link_max);
  if (atk_min != null) q = q.gte("atk", atk_min);
  if (atk_max != null) q = q.lte("atk", atk_max);
  if (def_min != null) q = q.gte("def", def_min);
  if (def_max != null) q = q.lte("def", def_max);

  q = q.order("name").range(offset, offset + limit - 1);

  const { data: localCards, error } = await q;
  if (error) console.error("Error buscando cartas:", error);

  const localResults: CardSearchResult[] = (localCards ?? []).map((c: CardSearchResult) => ({
    ...c,
    source: "local" as const,
  }));

  // 2. Siempre consultar la API de YGOPRODeck cuando hay un término de búsqueda
  let apiResults: CardSearchResult[] = [];
  let apiError: string | undefined;
  if (query) {
    const result = await fetchFromYGOProDeck(query);
    apiResults = result.cards;
    apiError = result.error;
    // Guardar en caché las que vengan de la API
    if (apiResults.length > 0) {
      await saveCardsToCache(supabase, apiResults);
    }
  }

  // 3. Combinar evitando duplicados por nombre (local primero, luego API)
  const existingNames = new Set(localResults.map(c => c.name.toLowerCase()));
  const newApiCards = apiResults.filter(c => !existingNames.has(c.name.toLowerCase()));
  const combined = [...localResults, ...newApiCards].slice(0, limit);

  return {
    cards: combined,
    total: combined.length,
    fromCache: apiResults.length === 0 && query ? false : true,
    apiError,
  };
}

export async function getCardById(id: string): Promise<CardSearchResult | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("cards").select("*").eq("id", id).single();
  if (error || !data) return null;
  return { ...data, source: "local" };
}

export async function getArchetypes(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select("archetype")
    .not("archetype", "is", null);
  if (error) return [];
  const unique = new Set<string>();
  for (const d of data ?? []) {
    if (d.archetype) unique.add(d.archetype);
  }
  return Array.from(unique).sort();
}

export async function getRaces(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select("race")
    .not("race", "is", null);
  if (error) return [];
  const unique = new Set<string>();
  for (const d of data ?? []) {
    if (d.race) unique.add(d.race);
  }
  return Array.from(unique).sort();
}
