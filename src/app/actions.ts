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

// ── Notificaciones push (docs/notificaciones.html) ──
export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Guarda la suscripción push de este dispositivo para el usuario actual. */
export async function savePushSubscription(sub: PushSubscriptionInput): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada" };
  const userAgent = (await headers()).get("user-agent");
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_user_agent: userAgent,
  });
  if (error) return { error: "No se pudieron activar las notificaciones en este dispositivo." };
  return { ok: "Notificaciones activadas." };
}

/** Quita la suscripción push de este dispositivo. */
export async function deletePushSubscription(endpoint: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada" };
  const { error } = await supabase.rpc("delete_push_subscription", { p_endpoint: endpoint });
  if (error) return { error: "No se pudieron desactivar las notificaciones." };
  return { ok: "Notificaciones desactivadas." };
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
