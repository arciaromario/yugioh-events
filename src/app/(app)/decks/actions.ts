"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import type { Legality } from "@/lib/decks";
import { parseYdk, ydkSize, type Zone } from "@/lib/domain/decks";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Resultado de un cambio en el editor: la legalidad recalculada para pintarla al momento. */
export type DeckChange = { error?: string; legality?: Legality; zone?: Zone };

function deckFields(form: FormData) {
  const name = text(form, "name");
  const description = text(form, "description") || null;
  if (!name) return { error: "Ponle un nombre al deck." } as const;
  if (name.length > 40) return { error: "El nombre admite como máximo 40 caracteres." } as const;
  if (description && description.length > 500) return { error: "La descripción admite como máximo 500 caracteres." } as const;
  const cover = text(form, "cover_card_id");
  if (!/^\d{1,10}$/.test(cover)) return { error: "Elige una carta para la portada del deck." } as const;
  return { name, description, cover_card_id: Number(cover) } as const;
}

/** Crea un deck vacío con su portada (RF-51, RF-57). Postgres rechaza el cuarto. */
export async function createDeck(_: ActionState, form: FormData): Promise<ActionState> {
  const fields = deckFields(form);
  if ("error" in fields) return { error: fields.error };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión ha caducado. Vuelve a entrar." };
  const { data, error } = await supabase.from("decks").insert({ owner_id: user.id, ...fields }).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/decks");
  redirect(`/decks/${data.id}`);
}

export async function updateDeck(deckId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const fields = deckFields(form);
  if ("error" in fields) return { error: fields.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("decks").update(fields).eq("id", deckId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Ese deck no es tuyo." };
  revalidatePath(`/decks/${deckId}`);
  revalidatePath("/decks");
  redirect(`/decks/${deckId}`);
}

export async function deleteDeck(deckId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("decks").delete().eq("id", deckId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Ese deck no es tuyo." };
  revalidatePath("/decks");
  redirect("/decks");
}

async function legality(supabase: Awaited<ReturnType<typeof createClient>>, deckId: string) {
  const { data } = await supabase.rpc("deck_legality", { p_deck: deckId });
  return (data ?? undefined) as Legality | undefined;
}

/**
 * Pone la cantidad de una carta en una zona (0 la quita). Se guarda en cada cambio (RF-52).
 * No recarga la página: el editor pinta el cambio y la legalidad que devuelve.
 */
export async function setDeckCard(deckId: string, cardId: number, zone: Zone, quantity: number): Promise<DeckChange> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_deck_card", { p_deck: deckId, p_card: cardId, p_zone: zone, p_quantity: quantity });
  if (error) return { error: error.message };
  return { zone: data as Zone, legality: await legality(supabase, deckId) };
}

/** Mueve una copia entre el Side y su zona natural. */
export async function moveDeckCard(deckId: string, cardId: number, from: Zone, to: Zone): Promise<DeckChange> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("move_deck_card", { p_deck: deckId, p_card: cardId, p_from: from, p_to: to, p_quantity: 1 });
  if (error) return { error: error.message };
  return { legality: await legality(supabase, deckId) };
}

/** Añade una copia de una carta a su zona natural (desde la ficha o el buscador del editor). */
export async function addCardToDeck(deckId: string, cardId: number, side = false): Promise<DeckChange> {
  const supabase = await createClient();
  const { data: card } = await supabase.from("cards").select("is_extra").eq("id", cardId).maybeSingle();
  if (!card) return { error: "Esa carta no está en el catálogo." };
  const zone: Zone = side ? "side" : card.is_extra ? "extra" : "main";
  const { data: current } = await supabase.from("deck_cards").select("quantity")
    .eq("deck_id", deckId).eq("card_id", cardId).eq("zone", zone).maybeSingle();
  if ((current?.quantity ?? 0) >= 3) return { error: "Ya tienes 3 copias de esta carta en el deck, el máximo." };
  return setDeckCard(deckId, cardId, zone, (current?.quantity ?? 0) + 1);
}

/** Carta de portada del deck (RF-57); null la quita. */
export async function setDeckCover(deckId: string, cardId: number | null): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("decks").update({ cover_card_id: cardId }).eq("id", deckId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Ese deck no es tuyo." };
  revalidatePath(`/decks/${deckId}`);
  revalidatePath("/decks");
  return { ok: cardId ? "Portada cambiada." : "Portada quitada." };
}

/** Importa un .ydk pegado (RF-56): sustituye todo el contenido del deck. */
export async function importYdk(deckId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const deck = parseYdk(String(form.get("ydk") ?? ""));
  if (ydkSize(deck) === 0) return { error: "No encuentro cartas. Pega el contenido de un archivo .ydk, con sus líneas #main, #extra y !side." };
  if (ydkSize(deck) > 150) return { error: "Ese .ydk tiene demasiadas cartas para un deck." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_deck", {
    p_deck: deckId,
    p_cards: { main: deck.main.map(String), extra: deck.extra.map(String), side: deck.side.map(String) },
  });
  if (error) return { error: error.message };
  revalidatePath(`/decks/${deckId}`);
  const { imported, unknown } = data as { imported: number; unknown: number[] };
  return unknown.length
    ? { ok: `Importadas ${imported} cartas. ${unknown.length === 1 ? "1 no está en el catálogo TCG y se ha omitido" : `${unknown.length} no están en el catálogo TCG y se han omitido`}.` }
    : { ok: `Importadas ${imported} cartas.` };
}
