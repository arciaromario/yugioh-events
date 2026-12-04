import { Smartphone } from "lucide-react";
import { notFound } from "next/navigation";
import { DuelSummaryCard } from "@/components/DuelSummaryCard";
import { AreaHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { loadSummaries } from "@/lib/duelSummaries";
import { loadDuel } from "@/lib/duels";
import { getSessionProfile } from "@/lib/supabase/server";
import { AdminDuelPanel } from "@/app/(app)/duelos/DuelActions";

const STATUS: Record<string, string> = {
  pending: "Aceptado, sin resultado todavía",
  reported: "Resultado reportado, sin confirmar",
  disputed: "En disputa",
  confirmed: "Confirmado",
};

/**
 * Duelo visto desde Administración (RF-82): el admin no juega, así que decide aquí los
 * duelos en disputa o con el resultado atascado, sin entrar en la app de jugadores.
 */
export default async function AdminDuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getSessionProfile();
  const d = await loadDuel(supabase, id);
  if (!d || !d.to) notFound();

  const status = d.match?.status;
  const canDecide = !!profile?.is_active && (status === "reported" || status === "disputed");
  const summary = d.match && status !== "pending"
    ? (await loadSummaries(supabase, [d.match.id])).get(d.match.id)?.summary
    : undefined;
  const g1 = d.match?.player1Games;
  const g2 = d.match?.player2Games;

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <AreaHeader title={`Duelo: ${d.from.alias} contra ${d.to.alias}`}>
        {d.from.alias} retó a {d.to.alias} el {formatDateTime(d.createdAt)} · Bo{d.bestOf}
      </AreaHeader>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-line p-4 text-sm">
        <dt className="text-mute">Estado</dt>
        <dd className="font-semibold">{status ? STATUS[status] ?? status : "Sin partida"}</dd>
        {g1 != null && g2 != null && (
          <>
            <dt className="text-mute">Resultado puesto</dt>
            <dd className="tabular-nums">{d.from.alias} {g1} · {d.to.alias} {g2}</dd>
          </>
        )}
        {d.match?.confirmedAt && (
          <>
            <dt className="text-mute">Confirmado</dt>
            <dd>{formatDateTime(d.match.confirmedAt)}</dd>
          </>
        )}
      </dl>

      {d.match?.singleDevice && status === "reported" && (
        <p className="-mt-3 flex items-center gap-1.5 text-sm text-mute">
          <Smartphone aria-hidden className="size-4" /> Resultado puesto desde el gestor con un solo móvil.
        </p>
      )}

      {d.message && (
        <blockquote className="border-l-2 border-brand pl-3">
          <p className="whitespace-pre-line">{d.message}</p>
          <footer className="mt-1 text-xs text-mute">{d.from.alias}</footer>
        </blockquote>
      )}

      {summary && <DuelSummaryCard summary={summary} names={[d.from.alias, d.to.alias]} />}

      {canDecide && d.match ? (
        <AdminDuelPanel challengeId={d.id} matchId={d.match.id} bestOf={d.bestOf} p1={d.from.alias} p2={d.to.alias} />
      ) : (
        <p className="text-sm text-mute">Este duelo no necesita que decidas nada.</p>
      )}
    </div>
  );
}
