"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { appOrigin } from "@/lib/origin";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin, type UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["player", "organizer", "admin"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Supabase = Awaited<ReturnType<typeof getSessionProfile>>["supabase"];

/**
 * Llama a la Edge Function invite-user con el token del admin: ella tiene la clave de
 * servicio que Auth exige para invitar, y comprueba que quien llama es admin.
 */
async function callInvite(supabase: Supabase, body: Record<string, string>): Promise<{ userId?: string; error?: string }> {
  const redirectTo = `${await appOrigin()}/auth/confirm?next=/nueva-contrasena`;
  const { data, error } = await supabase.functions.invoke("invite-user", { body: { ...body, redirectTo } });
  if (!error) return data as { userId?: string };
  // Los errores de la función llegan con su texto en el cuerpo de la respuesta.
  const res = (error as { context?: Response }).context;
  const detail = res && typeof res.json === "function"
    ? await res.json().then((j: { error?: string }) => j.error).catch(() => undefined)
    : undefined;
  return { error: detail ?? error.message };
}

/**
 * Invita a una persona (RF-113): la Edge Function invite-user crea la cuenta y Auth le
 * manda un correo para elegir su contraseña. Después se le pone el rol (Postgres comprueba las reglas de RF-59) y queda
 * en la bitácora.
 */
export async function inviteUser(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, profile } = await getSessionProfile();
  if (!isAdmin(profile)) return { error: "Solo un admin puede invitar usuarios." };

  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const alias = String(form.get("alias") ?? "").trim();
  const role = String(form.get("role") ?? "player") as UserRole;
  if (!EMAIL.test(email)) return { error: "Escribe un email válido." };
  if (alias.length < 2 || alias.length > 20) return { error: "El alias debe tener entre 2 y 20 caracteres." };
  if (!/^[a-zA-Z0-9_]+$/.test(alias)) return { error: "El alias solo puede llevar letras sin tilde, números y guion bajo." };
  if (!ROLES.includes(role)) return { error: "Elige un rol." };

  const { data: taken } = await supabase.from("profiles").select("id").ilike("alias", alias).maybeSingle();
  if (taken) return { error: `El alias ${alias} ya está cogido.` };

  const sent = await callInvite(supabase, { action: "invite", email, alias });
  if (sent.error || !sent.userId) return { error: `${sent.error ?? "No se pudo enviar la invitación"}.` };

  const userId = sent.userId;
  if (role !== "player") {
    const { error: roleError } = await supabase.rpc("admin_set_role", { p_user: userId, p_role: role });
    if (roleError) return { error: `Invitación enviada, pero no se pudo poner el rol: ${roleError.message}` };
  }
  const { error: logError } = await supabase.rpc("admin_record_invite", { p_user: userId, p_role: role });
  if (logError) return { error: `Invitación enviada, pero no quedó en la bitácora: ${logError.message}` };

  revalidatePath("/admin", "layout");
  redirect(`/admin/usuarios/${userId}?invitado=1`);
}

/** Reenvía la invitación a quien aún no ha entrado nunca (el enlace anterior caduca). */
export async function resendInvite(userId: string, email: string): Promise<ActionState> {
  const { supabase, profile } = await getSessionProfile();
  if (!isAdmin(profile)) return { error: "Solo un admin puede reenviar invitaciones." };
  const { data: accounts } = await supabase.rpc("admin_user_accounts");
  const account = ((accounts ?? []) as { id: string; email: string | null; last_sign_in_at: string | null }[])
    .find((a) => a.id === userId);
  if (!account || account.email !== email) return { error: "Usuario no encontrado." };
  if (account.last_sign_in_at) return { error: "Ya ha entrado alguna vez: si olvidó la contraseña, que la recupere desde el inicio de sesión." };

  const sent = await callInvite(supabase, { action: "resend", userId, email });
  if (sent.error) return { error: `${sent.error}.` };
  return { ok: "Invitación reenviada." };
}
