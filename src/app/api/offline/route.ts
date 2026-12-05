import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import type { OfflineOp } from "@/lib/domain/offlineTournament";
import { createClient } from "@/lib/supabase/server";
import { loadTournamentRaw } from "@/lib/tournament";

/**
 * Gestión de un torneo sin conexión (RF-166 a RF-169). Es una ruta y no una Server Action
 * porque la pantalla sin conexión puede venir de la caché de una versión anterior de la
 * app, y los ids de las Server Actions cambian en cada despliegue.
 *
 * - take: bloquea el torneo para este teléfono y devuelve sus datos.
 * - snapshot: los datos actuales (tras sincronizar).
 * - apply: aplica en orden las operaciones de la cola; se detiene en la primera que falla.
 * - release: termina el modo sin conexión.
 */
type Body =
  | { action: "take" | "snapshot" | "release"; tournamentId: string }
  | { action: "apply"; tournamentId: string; ops: OfflineOp[] };

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

function refresh(id: string) {
  revalidatePath(`/torneos/${id}`);
  revalidatePath(`/admin/torneos/${id}`);
  revalidatePath("/torneos");
  revalidatePath("/mi-partida");
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body?.tournamentId) return json({ error: "Petición no válida." }, 400);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Sesión caducada. Vuelve a entrar con conexión." }, 401);
  const id = body.tournamentId;

  if (body.action === "take") {
    const { error } = await supabase.rpc("take_tournament_offline", { p_tournament: id });
    if (error) return json({ error: error.message }, 409);
  }
  if (body.action === "take" || body.action === "snapshot") {
    const raw = await loadTournamentRaw(supabase, id);
    if (!raw) return json({ error: "Torneo no encontrado." }, 404);
    if (body.action === "take") refresh(id);
    return json({ raw, userId: user.id });
  }

  if (body.action === "apply") {
    const applied: string[] = [];
    for (const op of body.ops ?? []) {
      const { id: opId, at, ...rest } = op;
      const { error } = await supabase.rpc("apply_offline_op", { p_id: opId, p_tournament: id, p_op: rest, p_done_at: at });
      if (error) {
        if (applied.length) refresh(id);
        return json({ applied, failedId: opId, error: error.message }, 409);
      }
      applied.push(opId);
    }
    if (applied.length) refresh(id);
    return json({ applied });
  }

  if (body.action === "release") {
    const { error } = await supabase.rpc("release_tournament_offline", { p_tournament: id });
    if (error) return json({ error: error.message }, 409);
    refresh(id);
    return json({ ok: true });
  }

  return json({ error: "Acción no válida." }, 400);
}
