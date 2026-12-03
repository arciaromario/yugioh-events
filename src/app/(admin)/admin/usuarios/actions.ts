"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";
import { ROLE_LABEL, type UserRole } from "@/lib/types";

/**
 * Gestión de cuentas (RF-04, RF-59, RF-73). Las RPC comprueban que quien llama es
 * admin, que nadie se cambia a sí mismo, que queda al menos un admin activo, y dejan
 * cada cambio en la bitácora.
 */
async function call(fn: string, args: Record<string, unknown>, ok: string, fallback: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc(fn, args);
  if (error) return { error: error.message || fallback };
  revalidatePath("/", "layout");
  return { ok };
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionState> {
  return call("admin_set_active", { p_user: userId, p_active: active },
    active ? "Cuenta reactivada." : "Cuenta desactivada.", "No se pudo actualizar la cuenta.");
}

export async function setUserRole(userId: string, role: UserRole): Promise<ActionState> {
  return call("admin_set_role", { p_user: userId, p_role: role },
    `Ahora su rol es ${ROLE_LABEL[role]}.`, "No se pudo cambiar el rol.");
}
