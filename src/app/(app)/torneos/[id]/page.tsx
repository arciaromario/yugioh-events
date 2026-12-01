import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui";
import { recommendFormat, MIN_PLAYERS } from "@/lib/domain/format";
import { getSessionProfile } from "@/lib/supabase/server";
import { STATUS_LABEL, type Tournament } from "@/lib/types";
import { ReserveButton } from "./ReserveButton";

export default async function TorneoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const { data: t } = await supabase.from("tournaments").select("*").eq("id", id).single<Tournament>();
  if (!t) notFound();

  const { data: regs } = await supabase
    .from("registrations")
    .select("player_id, status, deck_name, created_at, profiles(alias, elo)")
    .eq("tournament_id", id)
    .in("status", ["confirmed", "waitlist"])
    .order("created_at");
  const players = (regs ?? []) as unknown as {
    player_id: string; status: string; deck_name: string | null; profiles: { alias: string; elo: number };
  }[];
  const confirmed = players.filter((p) => p.status === "confirmed");
  const waitlist = players.filter((p) => p.status === "waitlist");
  const mine = players.find((p) => p.player_id === user?.id);
  const open = t.status === "published" && new Date(t.registration_deadline) > new Date();
  const format = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length) : null;

  return (
    <>
      <PageHeader title={t.name} />
      <Card className="mb-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-mute">Fecha</dt>
          <dd>{new Date(t.starts_at).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}</dd>
          <dt className="text-mute">Lugar</dt><dd>{t.location ?? "Por definir"}</dd>
          <dt className="text-mute">Formato</dt><dd>{t.game_format} · Bo{t.best_of}</dd>
          <dt className="text-mute">Estado</dt><dd>{STATUS_LABEL[t.status]}</dd>
          <dt className="text-mute">Inscripción hasta</dt>
          <dd>{new Date(t.registration_deadline).toLocaleString("es", { dateStyle: "short", timeStyle: "short" })}</dd>
          <dt className="text-mute">Estructura</dt>
          <dd>
            {t.swiss_rounds
              ? `${t.swiss_rounds} rondas + top ${t.top_cut}`
              : format ? `${format.swissRounds} rondas + top ${format.topCut} (propuesta)` : `Mínimo ${MIN_PLAYERS} jugadores`}
          </dd>
        </dl>
        {t.description && <p className="mt-3 whitespace-pre-line text-sm">{t.description}</p>}
      </Card>

      <ReserveButton
        tournamentId={t.id}
        open={open}
        mine={mine?.status as "confirmed" | "waitlist" | undefined}
        spotsLeft={Math.max(0, t.capacity - confirmed.length)}
      />

      <h2 className="mt-6 mb-2 font-display text-xl font-bold">
        Inscritos <span className="tabular-nums text-mute">{confirmed.length}/{t.capacity}</span>
      </h2>
      <ol className="divide-y divide-line rounded-xl border border-line">
        {confirmed.map((p, i) => (
          <li key={p.player_id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span><span className="mr-2 tabular-nums text-mute">{i + 1}</span>{p.profiles.alias}</span>
            <span className="text-sm tabular-nums text-mute">{p.profiles.elo}</span>
          </li>
        ))}
        {confirmed.length === 0 && <li className="px-4 py-3 text-mute">Aún no hay inscritos.</li>}
      </ol>
      {waitlist.length > 0 && (
        <p className="mt-3 text-sm text-mute">
          Lista de espera: {waitlist.map((p) => p.profiles.alias).join(", ")}
        </p>
      )}
    </>
  );
}
