"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/**
 * Crea un torneo (RF-66). Postgres comprueba el rol, el formato y los límites de los
 * organizadores (RF-70), y deja a quien lo crea como dueño.
 */
export async function createTournament(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, user } = await getSessionProfile();
  if (!user) return { error: "Sesión caducada. Vuelve a entrar." };
  const { data, error } = await supabase.rpc("create_tournament", {
    p_name: text(form, "name"),
    p_starts_at: text(form, "starts_at"), // ISO, convertido en el navegador
    p_location: text(form, "location"),
    p_game_format: text(form, "game_format"),
    p_best_of: Number(form.get("best_of")),
    p_capacity: Number(form.get("capacity")),
    p_deadline: text(form, "registration_deadline"), // ISO, convertido en el navegador
    p_description: text(form, "description"),
    p_publish: form.get("publish") === "on",
  });
  if (error) return { error: error.message || "No se pudo crear el torneo." };
  revalidatePath("/torneos");
  revalidatePath("/organizar");
  redirect(`/organizar/torneos/${data}`);
}
