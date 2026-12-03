import { Layers } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { expiresIn } from "@/lib/domain/duels";
import { loadDuel, phaseOf, scoreFor, type DuelPlayer } from "@/lib/duels";
import { getSessionProfile } from "@/lib/supabase/server";
import { AdminDuelPanel, DuelActions } from "../DuelActions";
import { phaseLabel } from "../DuelRow";

/** Detalle de un duelo: jugadores, formato, estado, resultado y acciones (RF-79 a RF-84). */
export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const d = await loadDuel(supabase, id);
  if (!d) notFound();

  const me = user!.id;
  const playing = me === d.from.id || me === d.to.id;
  const phase = phaseOf(d, playing ? me : null);
  // Visto desde fuera (un admin), se cuenta desde quien retó.
  const viewer = playing ? me : d.from.id;
  const left = d.from.id === viewer ? d.from : d.to;
  const right = d.from.id === viewer ? d.to : d.from;
  const s = scoreFor(d, viewer);
  const isAdmin = profile?.role === "admin";
  // Un admin que no juega solo decide un duelo con resultado reportado o en disputa (RF-82).
  const canDecide = isAdmin && profile.is_active && !playing && (d.match?.status === "reported" || d.match?.status === "disputed");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`Duelo: ${d.from.alias} contra ${d.to.alias}`} />

      <section aria-label="Jugadores y resultado" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-line bg-card px-3 py-5 text-center">
        <Side p={left} delta={d.match?.delta[left.id]} you={playing} />
        <div className="flex flex-col items-center gap-1">
          {s ? (
            <p className="font-display text-4xl font-bold tabular-nums" aria-label={`${s.mine} a ${s.theirs}`}>{s.mine}-{s.theirs}</p>
          ) : (
            <p aria-hidden className="font-display text-2xl font-bold text-mute">vs</p>
          )}
          <p className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs font-semibold">Bo{d.bestOf}</p>
        </div>
        <Side p={right} delta={d.match?.delta[right.id]} />
      </section>

      <div className="-mt-2 flex flex-col gap-1">
        <p className="font-semibold">{playing ? phaseLabel(phase, d, me) : outsiderLabel(phase)}</p>
        {d.match?.status === "confirmed" && !d.match.countsForElo && (
          <p className="text-sm text-mute">No contó para el Elo: ya habíais jugado los duelos con Elo de esa semana.</p>
        )}
        <p className="text-sm text-mute">
          {d.from.alias} retó a {d.to.alias} el {formatDateTime(d.createdAt)}
          {d.status === "pending" && phase !== "expired" && ` · ${expiresIn(d.expiresAt)}`}
          {d.match?.confirmedAt && ` · confirmado el ${formatDateTime(d.match.confirmedAt)}`}
        </p>
      </div>

      {((d.message && (playing || isAdmin)) || d.deck) && (
        <div className="flex flex-col gap-3">
          {/* El mensaje del reto es entre los dos jugadores: no se enseña a quien solo mira. */}
          {d.message && (playing || isAdmin) && (
            <blockquote className="border-l-2 border-brand pl-3">
              <p className="whitespace-pre-line">{d.message}</p>
              <footer className="mt-1 text-xs text-mute">{d.from.alias}</footer>
            </blockquote>
          )}
          {d.deck && (
            <Link href={`/decks/${d.deck.id}`} className="flex min-h-11 items-center gap-2 text-sm hover:text-brand">
              <Layers aria-hidden className="size-4 text-brand" />
              <span>{d.from.alias} juega con <span className="font-semibold">{d.deck.name}</span></span>
            </Link>
          )}
        </div>
      )}

      {playing && (
        <DuelActions
          challengeId={d.id}
          matchId={d.match?.id ?? null}
          phase={phase}
          bestOf={d.bestOf}
          rival={right.alias}
          reported={d.match && (d.match.status === "reported") ? s : null}
        />
      )}

      {canDecide && d.match && (
        <AdminDuelPanel challengeId={d.id} matchId={d.match.id} bestOf={d.bestOf} p1={d.from.alias} p2={d.to.alias} />
      )}
    </div>
  );
}

function outsiderLabel(phase: ReturnType<typeof phaseOf>): string {
  const L: Record<string, string> = {
    sent: "Esperando respuesta", to_report: "Aceptado, sin resultado todavía", waiting: "Resultado reportado, sin confirmar",
    disputed: "En disputa", done: "Confirmado", declined: "Rechazado", cancelled: "Cancelado", expired: "Caducado",
  };
  return L[phase] ?? "";
}

function Side({ p, delta, you }: { p: DuelPlayer; delta?: number; you?: boolean }) {
  return (
    <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg py-1 hover:text-brand">
      <Avatar alias={p.alias} url={p.avatar_url} size={56} />
      <span className="max-w-full truncate font-semibold">{p.alias}{you && <span className="sr-only"> (tú)</span>}</span>
      <span className="text-sm text-mute tabular-nums">
        {p.elo}
        {delta !== undefined && (
          <span className={`ml-1.5 font-semibold ${delta > 0 ? "text-ok" : delta < 0 ? "text-danger" : ""}`}>
            {delta > 0 ? "+" : delta < 0 ? "−" : "±"}{Math.abs(delta)}
          </span>
        )}
      </span>
    </Link>
  );
}
