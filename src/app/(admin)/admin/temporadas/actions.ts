"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

function refresh() {
  revalidatePath("/ranking");
  revalidatePath("/admin/temporadas");
}

/**
 * Crea una temporada del ranking o, con `id`, cambia su nombre y sus fechas (RF-38, RF-76).
 * La RPC comprueba que es admin, valida las fechas y lo deja en la bitácora.
 */
export async function saveSeason(id: string | null, _: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const name = String(form.get("name") ?? "").trim();
  const starts = String(form.get("starts_on") ?? "");
  const ends = String(form.get("ends_on") ?? "");
  if (!name) return { error: "Ponle un nombre a la temporada." };
  if (!starts || !ends) return { error: "Indica la fecha de inicio y la de fin." };
  if (ends < starts) return { error: "La fecha de fin no puede ser anterior a la de inicio." };
  const { error } = await supabase.rpc("admin_save_season", { p_id: id, p_name: name, p_starts: starts, p_ends: ends });
  if (error) return { error: error.message || "No se pudo guardar la temporada." };
  refresh();
  return { ok: id ? `Temporada «${name}» guardada.` : `Temporada «${name}» creada.` };
}

/** Borra una temporada. Las partidas y el Elo histórico no cambian. */
export async function deleteSeason(id: string): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { error } = await supabase.rpc("admin_delete_season", { p_id: id });
  if (error) return { error: error.message || "No se pudo borrar la temporada." };
  refresh();
  return { ok: "Temporada borrada." };
}
