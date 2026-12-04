import { Gamepad2, HelpCircle, Layers, Smartphone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { DuelSummaryCard } from "@/components/DuelSummaryCard";
import { PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { expiresIn } from "@/lib/domain/duels";
import { loadSummaries } from "@/lib/duelSummaries";
import { eloRangeLabel, loadDuel, phaseOf, scoreFor, type DuelPlayer } from "@/lib/duels";
import { getSessionProfile } from "@/lib/supabase/server";
import { DeckPicker } from "@/components/DeckPicker";
import { setMatchDeck } from "../actions";
import { AdminDuelPanel, DuelActions } from "../DuelActions";
import { phaseLabel } from "../DuelRow";

/** Detalle de un duelo: jugadores, formato, estado, resultado y acciones (RF-79 a RF-85, RF-101). */
export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSessionProfile();
  const d = await loadDuel(supabase, id);
  if (!d) notFound();

  const me = user!.id;
  const playing = me === d.from.id || me === d.to?.id;
  const phase = phaseOf(d, playing ? me : d.to ? null : me);
  // Visto desde fuera (un admin, o un reto abierto ajeno), se cuenta desde quien retó.
  const viewer = playing ? me : d.from.id;
  const left = d.from.id === viewer ? d.from : d.to;
  const right = d.from.id === viewer ? d.to : d.from;
  const s = scoreFor(d, viewer);
  const isAdmin = profile?.role === "admin";
  // Un admin que no juega solo decide un duelo con resultado reportado o en disputa (RF-82).
  const canDecide = isAdmin && profile.is_active && !playing && (d.match?.status === "reported" || d.match?.status === "disputed");
  const fits = (d.eloMin === null || (profile?.elo ?? 0) >= d.eloMin) && (d.eloMax === null || (profile?.elo ?? 0) <= d.eloMax);

  // ¿Hay un gestor con dos móviles abierto en este duelo? (RF-102)
  const { data: session } = d.match?.status === "pending" && playing
    ? await supabase.from("duel_sessions").select("started_by").eq("match_id", d.match.id).maybeSingle()
    : { data: null };
  // Resumen del gestor (RF-109), si el duelo se jugó con él y ya tiene resultado.
  const summary = d.match && d.to && d.match.status !== "pending"
    ? (await loadSummaries(supabase, [d.match.id])).get(d.match.id)?.summary
    : undefined;
  const sessionBy = session ? (session.started_by === d.from.id ? d.from : d.to) : null;
  // Deck de cada jugador (RF-95): el del reto hasta que hay partida; luego el que puso cada uno.
  const [{ data: used }, { data: myDecks }] = await Promise.all([
    d.match ? supabase.from("match_decks").select("player_id, deck:decks(id, name)").eq("match_id", d.match.id) : Promise.resolve({ data: [] }),
    playing && d.match ? supabase.from("decks").select("id, name").eq("owner_id", me).order("name") : Promise.resolve({ data: [] }),
  ]);
  const deckOf = new Map(((used ?? []) as unknown as { player_id: string; deck: { id: string; name: string } }[]).map((u) => [u.player_id, u.deck]));
  if (!d.match && d.deck) deckOf.set(d.from.id, d.deck);
  const shownDecks = [d.from, d.to].filter((p): p is DuelPlayer => Boolean(p && deckOf.has(p.id) && !(playing && p.id === me && d.match)));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={d.to ? `Duelo: ${d.from.alias} contra ${d.to.alias}` : `Reto abierto de ${d.from.alias}`} />

      <section aria-label="Jugadores y resultado" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-line bg-card px-3 py-5 text-center">
        <Side p={left} delta={left ? d.match?.delta[left.id] : undefined} you={playing} />
        <div className="flex flex-col items-center gap-1">
          {s ? (
            <p className="font-display text-4xl font-bold tabular-nums" aria-label={`${s.mine} a ${s.theirs}`}>{s.mine}-{s.theirs}</p>
          ) : (
            <p aria-hidden className="font-display text-2xl font-bold text-mute">vs</p>
          )}
          <p className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs font-semibold">Bo{d.bestOf}</p>
        </div>
        <Side p={right} delta={right ? d.match?.delta[right.id] : undefined} />
      </section>

      <div className="-mt-2 flex flex-col gap-1">
        <p className="font-semibold">{playing || phase === "open" ? phaseLabel(phase, d, me) : outsiderLabel(phase)}</p>
        {d.match?.status === "confirmed" && !d.match.countsForElo && (
          <p className="text-sm text-mute">No contó para el Elo: ya habíais jugado los duelos con Elo de esa semana.</p>
        )}
        {d.match?.singleDevice && d.match.status === "reported" && (
          <p className="flex items-center gap-1.5 text-sm text-mute">
            <Smartphone aria-hidden className="size-4" /> Resultado puesto desde el gestor con un solo móvil.
          </p>
        )}
        <p className="text-sm text-mute">
          {d.open ? `${d.from.alias} publicó un reto abierto (${eloRangeLabel(d.eloMin, d.eloMax)})` : `${d.from.alias} retó a ${d.to?.alias}`} el {formatDateTime(d.createdAt)}
          {d.status === "pending" && phase !== "expired" && ` · ${expiresIn(d.expiresAt)}`}
          {d.match?.confirmedAt && ` · confirmado el ${formatDateTime(d.match.confirmedAt)}`}
        </p>
      </div>

      {sessionBy && (
        <Link href={`/duelos/${d.id}/jugar`} className="flex min-h-14 items-center gap-3 rounded-xl border border-brand/40 bg-brand-solid/8 px-4 py-3 hover:border-brand">
          <Gamepad2 aria-hidden className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Gestor de duelo abierto</span>
            <span className="block text-sm text-mute">
              {sessionBy?.id === me ? "Lo abriste tú, cada uno en su móvil." : `${sessionBy?.alias} lo abrió: únete desde tu móvil.`}
            </span>
          </span>
        </Link>
      )}

      {((d.message && (playing || isAdmin || phase === "open")) || shownDecks.length > 0) && (
        <div className="flex flex-col gap-3">
          {/* El mensaje del reto es para quien juega (o, en un reto abierto, para quien puede aceptarlo). */}
          {d.message && (playing || isAdmin || phase === "open") && (
            <blockquote className="border-l-2 border-brand pl-3">
              <p className="whitespace-pre-line">{d.message}</p>
              <footer className="mt-1 text-xs text-mute">{d.from.alias}</footer>
            </blockquote>
          )}
          {shownDecks.map((p) => {
            const deck = deckOf.get(p.id)!;
            return (
              <Link key={p.id} href={`/decks/${deck.id}`} className="flex min-h-11 items-center gap-2 text-sm hover:text-brand">
                <Layers aria-hidden className="size-4 text-brand" />
                <span>{p.alias} {d.match?.status === "confirmed" ? "jugó" : "juega"} con <span className="font-semibold">{deck.name}</span></span>
              </Link>
            );
          })}
        </div>
      )}

      {playing && d.match && (myDecks ?? []).length > 0 && (
        <DeckPicker
          label="Tu deck en este duelo"
          hint="Cuenta para el récord de victorias y derrotas del deck."
          decks={myDecks ?? []}
          current={deckOf.get(me)?.id ?? null}
          save={setMatchDeck.bind(null, d.id, d.match.id)}
        />
      )}

      {(playing || phase === "open") && (
        <DuelActions
          challengeId={d.id}
          matchId={d.match?.id ?? null}
          phase={phase}
          bestOf={d.bestOf}
          rival={right?.alias ?? null}
          reported={d.match && (d.match.status === "reported") ? s : null}
          openFits={fits}
          openRange={eloRangeLabel(d.eloMin, d.eloMax)}
        />
      )}

      {summary && d.to && <DuelSummaryCard summary={summary} names={[d.from.alias, d.to.alias]} />}

      {canDecide && d.match && d.to && (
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

function Side({ p, delta, you }: { p: DuelPlayer | null; delta?: number; you?: boolean }) {
  if (!p) {
    return (
      <div className="flex min-w-0 flex-col items-center gap-1.5 py-1">
        <span aria-hidden className="grid size-14 place-items-center rounded-full border border-dashed border-line text-mute">
          <HelpCircle className="size-6" />
        </span>
        <span className="font-semibold text-mute">Sin rival</span>
        <span className="text-sm text-mute">el primero que acepte</span>
      </div>
    );
  }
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
