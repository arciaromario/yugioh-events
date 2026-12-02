"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/actions";
import { getSessionProfile } from "@/lib/supabase/server";

/** Crea una temporada del ranking (RF-38). */
export async function createSeason(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") return { error: "Solo el admin puede crear temporadas." };
  const name = String(form.get("name") ?? "").trim();
  const starts = String(form.get("starts_on") ?? "");
  const ends = String(form.get("ends_on") ?? "");
  if (!name) return { error: "Ponle un nombre a la temporada." };
  if (!starts || !ends) return { error: "Indica la fecha de inicio y la de fin." };
  if (ends < starts) return { error: "La fecha de fin no puede ser anterior a la de inicio." };
  const { error } = await supabase.from("seasons").insert({ name, starts_on: starts, ends_on: ends });
  if (error) return { error: "No se pudo crear la temporada." };
  revalidatePath("/ranking");
  revalidatePath("/admin/temporadas");
  return { ok: `Temporada «${name}» creada.` };
}

/** Borra una temporada. Las partidas y el Elo histórico no cambian. */
export async function deleteSeason(id: string): Promise<ActionState> {
  const { supabase, profile } = await getSessionProfile();
  if (profile?.role !== "admin") return { error: "Solo el admin puede borrar temporadas." };
  const { error } = await supabase.from("seasons").delete().eq("id", id);
  if (error) return { error: "No se pudo borrar la temporada." };
  revalidatePath("/ranking");
  revalidatePath("/admin/temporadas");
  return { ok: "Temporada borrada." };
}
