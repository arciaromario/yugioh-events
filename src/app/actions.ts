"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getSessionProfile } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string } | undefined;

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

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

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const alias = text(form, "alias");
  if (alias.length < 2) return { error: "El alias debe tener al menos 2 caracteres" };
  const { data, error } = await supabase.auth.signUp({
    email: text(form, "email"),
    password: text(form, "password"),
    options: { data: { alias } },
  });
  if (error) return { error: error.message };
  if (!data.session) return { ok: "Revisa tu email para confirmar la cuenta." };
  redirect("/torneos");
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
      starts_at: new Date(text(form, "starts_at")).toISOString(),
      location: text(form, "location") || null,
      game_format: text(form, "game_format"),
      best_of: Number(form.get("best_of")),
      capacity: Number(form.get("capacity")),
      registration_deadline: new Date(text(form, "registration_deadline")).toISOString(),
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
