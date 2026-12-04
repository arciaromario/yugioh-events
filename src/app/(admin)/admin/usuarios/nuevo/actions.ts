"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { createServiceClient } from "@/lib/supabase/admin";
import { getSessionProfile } from "@/lib/supabase/server";
import { isAdmin, type UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["player", "organizer", "admin"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Invita a una persona (RF-113): Auth crea la cuenta y le manda un correo para elegir su
 * contraseña. Después se le pone el rol (Postgres comprueba las reglas de RF-59) y queda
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

  const service = createServiceClient();
  if (!service) {
    return { error: "Falta configurar la clave de servicio de Supabase en el servidor (SUPABASE_SERVICE_ROLE_KEY)." };
  }
  const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
    data: { alias },
    redirectTo: `${await origin()}/auth/confirm?next=/nueva-contrasena`,
  });
  if (error || !data.user) {
    const exists = /already|registered|exists/i.test(error?.message ?? "");
    return { error: exists ? "Ya hay una cuenta con ese email." : `No se pudo enviar la invitación: ${error?.message ?? "error desconocido"}` };
  }

  const userId = data.user.id;
  if (role !== "player") {
    const { error: roleError } = await supabase.rpc("admin_set_role", { p_user: userId, p_role: role });
    if (roleError) return { error: `Invitación enviada, pero no se pudo poner el rol: ${roleError.message}` };
  }
  await supabase.rpc("admin_record_invite", { p_user: userId, p_role: role });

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

  const service = createServiceClient();
  if (!service) return { error: "Falta configurar la clave de servicio de Supabase en el servidor (SUPABASE_SERVICE_ROLE_KEY)." };
  const { error } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${await origin()}/auth/confirm?next=/nueva-contrasena`,
  });
  if (error) return { error: `No se pudo reenviar: ${error.message}` };
  return { ok: "Invitación reenviada." };
}
