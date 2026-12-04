import { Ban, Settings2, Trophy } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setRegistrationDeck } from "@/app/actions";
import { Avatar } from "@/components/Avatar";
import { DeckPicker } from "@/components/DeckPicker";
import { StatusPill } from "@/components/StatusPill";
import { RoundMatches } from "@/components/RoundMatches";
import { TabBar } from "@/components/TabBar";
import { buttonClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { MIN_PLAYERS, recommendFormat } from "@/lib/domain/format";
import { loadSettings } from "@/lib/settings";
import { getSessionProfile } from "@/lib/supabase/server";
import { loadTournament, type TournamentRound } from "@/lib/tournament";
import { ReserveButton } from "./ReserveButton";
import { Standings } from "./Standings";

/** Nombre de cada fase del top según cuántas partidas tiene. */
const STAGE: Record<number, string> = { 1: "Final", 2: "Semifinales", 4: "Cuartos de final", 8: "Octavos de final" };
const stageName = (r: TournamentRound) => STAGE[r.matches.length] ?? `Ronda ${r.number}`;

export default async function TorneoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  // Cierra las inscripciones vencidas al momento (pg_cron lo hace también cada 5 minutos).
  await supabase.rpc("close_expired_registrations");
  const [view, { data: canManage }] = await Promise.all([
    loadTournament(supabase, id),
    supabase.rpc("can_manage_tournament", { p_tournament: id }),
  ]);
  if (!view) notFound();

  const { tournament: t, confirmed, waitlist, rounds, standings, current, topRounds, finalStandings, statusOf } = view;
  const preStart = ["draft", "published", "registration_closed"].includes(t.status);
  const finished = t.status === "finished";
  const started = rounds.length > 0;
  const mine = view.registrations.find((r) => r.player.id === user?.id);
  const open = t.status === "published" && new Date(t.registration_deadline) > new Date();
  const { format_table: formatTable } = await loadSettings(supabase);
  const proposal = confirmed.length >= MIN_PLAYERS ? recommendFormat(confirmed.length, formatTable) : null;
  const champion = finalStandings.find((r) => r.finalPosition === 1);
  const top = t.top_cut ?? 0;
  // Deck con el que juego (RF-95): se elige mientras el torneo no ha empezado.
  const pickDeck = Boolean(user && mine?.status === "confirmed" && ["published", "registration_closed"].includes(t.status));
  const [myDecks, myDeck] = pickDeck ? await Promise.all([
    supabase.from("decks").select("id, name").eq("owner_id", user!.id).order("updated_at", { ascending: false }).then(({ data }) => data ?? []),
    supabase.from("registrations").select("deck_id").eq("tournament_id", t.id).eq("player_id", user!.id).maybeSingle()
      .then(({ data }) => (data?.deck_id as string | null) ?? null),
  ]) : [[], null];

  // Pestañas: Ronda 1…N del suizo, Top cut (todas sus fases), Clasificación e Info.
  const swissRounds = rounds.filter((r) => r.phase === "swiss").sort((a, b) => a.number - b.number);
  const currentTop = topRounds.at(-1);
  const tabs = [
    ...swissRounds.map((r) => ({
      key: `r${r.number}`,
      label: `Ronda ${r.number}`,
      href: `/torneos/${id}?tab=r${r.number}`,
      hint: r.confirmed < r.matches.length ? `${r.confirmed}/${r.matches.length}` : undefined,
    })),
    ...(topRounds.length ? [{
      key: "top",
      label: "Top cut",
      href: `/torneos/${id}?tab=top`,
      hint: currentTop && currentTop.confirmed < currentTop.matches.length ? `${currentTop.confirmed}/${currentTop.matches.length}` : undefined,
    }] : []),
    { key: "clasificacion", label: "Clasificación", href: `/torneos/${id}?tab=clasificacion` },
    { key: "info", label: "Info", href: `/torneos/${id}?tab=info` },
  ];
  const defaultTab = finished ? "clasificacion" : t.status === "top_cut" ? "top" : `r${current?.number ?? swissRounds.at(-1)?.number ?? 1}`;
  const tab = tabs.some((x) => x.key === tabParam) ? tabParam! : defaultTab;
  const shownRound = tab.startsWith("r") ? swissRounds.find((r) => `r${r.number}` === tab) : undefined;
  const showInfo = !started || tab === "info";
  const players = started ? view.registrations.filter((r) => r.status !== "waitlist") : confirmed;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-logo text-3xl font-bold tracking-tight">{t.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusPill status={t.status} />
          {t.status === "swiss" && t.swiss_rounds && (
            <span className="text-sm text-mute tabular-nums">Ronda {t.current_round} de {t.swiss_rounds}</span>
          )}
          {t.status === "top_cut" && currentTop && <span className="text-sm text-mute">{stageName(currentTop)}</span>}
        </div>
        {/* Única entrada a la gestión desde la app de jugadores (RF-63) */}
        {canManage && (
          <Link href={`/organizar/torneos/${id}`} className={`${buttonClass("secondary")} mt-3 min-h-11 px-3 text-sm`}>
            <Settings2 aria-hidden className="size-4" /> Gestionar torneo
          </Link>
        )}
        {t.status === "cancelled" && (
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm">
            <Ban aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            Este torneo se canceló. Se avisó a todos los inscritos y no se jugará.
          </p>
        )}
        {champion && (
          <Link href={`/jugadores/${encodeURIComponent(champion.player.alias)}`}
            className="mt-4 flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
            <Trophy aria-hidden className="size-7 shrink-0 text-gold" />
            <Avatar alias={champion.player.alias} url={champion.player.avatar_url} size={40} />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-gold">Campeón</span>
              <span className="block truncate font-display text-xl font-bold">{champion.player.alias}</span>
            </span>
          </Link>
        )}
      </div>

      {/* Pestañas del torneo empezado: todo su contenido va debajo */}
      {started && <TabBar label="Secciones del torneo" tabs={tabs} active={tab} />}

      {/* Detalles */}
      {showInfo && <>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card p-4 text-sm">
        <dt className="text-mute">Fecha</dt><dd>{formatDateTime(t.starts_at)}</dd>
        <dt className="text-mute">Lugar</dt><dd>{t.location ?? "Por definir"}</dd>
        <dt className="text-mute">Formato</dt><dd>{t.game_format} · Bo{t.best_of}</dd>
        {preStart && <><dt className="text-mute">Inscripción</dt><dd>Hasta el {formatDateTime(t.registration_deadline)}</dd></>}
        <dt className="text-mute">Estructura</dt>
        <dd>
          {t.swiss_rounds
            ? `${t.swiss_rounds} rondas suizas${top ? ` + top ${top}` : ""}`
            : proposal ? `${proposal.swissRounds} rondas + top ${proposal.topCut} (propuesta)` : `Mínimo ${MIN_PLAYERS} jugadores`}
        </dd>
      </dl>
      {t.description && <p className="-mt-2 whitespace-pre-line">{t.description}</p>}
      </>}

      {/* Reserva de puesto */}
      {preStart && (
        <ReserveButton
          tournamentId={t.id} open={open}
          mine={mine?.status === "confirmed" || mine?.status === "waitlist" ? mine.status : undefined}
          spotsLeft={Math.max(0, t.capacity - confirmed.length)}
        />
      )}
      {pickDeck && (
        <DeckPicker
          label="Tu deck en este torneo"
          hint="Los demás lo verán en la lista de inscritos y contará en el récord del deck."
          decks={myDecks} current={myDeck}
          save={setRegistrationDeck.bind(null, t.id)}
        />
      )}

      {/* Ronda del suizo */}
      {shownRound && (
        <section aria-label={`Ronda ${shownRound.number}`} className="flex flex-col gap-3">
          <RoundMatches round={shownRound} me={user?.id} statusOf={statusOf} />
        </section>
      )}

      {/* Top cut: todas sus fases, de la primera a la final */}
      {started && tab === "top" && (
        <section aria-label="Top cut" className="flex flex-col gap-5">
          {t.status === "top_cut" && (
            <p className="text-sm text-mute">Eliminación directa a Bo{t.best_of}, sin empates. Al confirmarse cada fase se empareja la siguiente; la final cierra el torneo.</p>
          )}
          {topRounds.map((r) => (
            <div key={r.number} className="flex flex-col gap-2">
              <h2 className="flex items-baseline justify-between font-display text-lg font-bold">
                {stageName(r)}
                <span className="text-sm font-normal text-mute tabular-nums">{r.confirmed}/{r.matches.length}</span>
              </h2>
              <RoundMatches round={r} me={user?.id} statusOf={statusOf} />
            </div>
          ))}
        </section>
      )}

      {/* Clasificación: posiciones finales (si terminó) y la del suizo */}
      {started && tab === "clasificacion" && (
        <div className="flex flex-col gap-6">
          {finished && finalStandings.length > 0 && (
            <section aria-labelledby="sec-final" className="flex flex-col gap-2">
              <h2 id="sec-final" className="font-display text-lg font-bold">Posiciones finales</h2>
              <ol className="divide-y divide-line rounded-xl border border-line">
                {finalStandings.map((r) => (
                  <li key={r.player.id}>
                    <Link href={`/jugadores/${encodeURIComponent(r.player.alias)}`} className="flex min-h-12 items-center gap-3 px-4 py-2">
                      <span className={`w-8 font-display text-lg font-bold tabular-nums ${r.finalPosition === 1 ? "text-gold" : "text-mute"}`}>
                        {r.finalPosition}.º
                      </span>
                      <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{r.player.alias}</span>
                      {r.finalPosition === 1 && <Trophy aria-label="Campeón" className="size-5 text-gold" />}
                      {r.status === "dropped" && <span className="text-xs text-mute">Retirado</span>}
                      {r.status === "disqualified" && <span className="text-xs text-danger">Descalificado</span>}
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section aria-labelledby="sec-suizo" className="flex flex-col gap-2">
            {(finished || topRounds.length > 0) && <h2 id="sec-suizo" className="font-display text-lg font-bold">Fase suiza</h2>}
            {standings.length > 0
              ? <Standings rows={standings} topCut={top} me={user?.id} statusOf={statusOf} />
              : <p className="text-sm text-mute">La clasificación aparece con el primer resultado confirmado.</p>}
          </section>
        </div>
      )}

      {/* Inscritos (antes de empezar, o en Info) */}
      {showInfo && (
        <section aria-labelledby="sec-inscritos" className="flex flex-col gap-3">
          <h2 id="sec-inscritos" className="font-display text-xl font-bold tracking-tight">
            Inscritos <span className="text-mute tabular-nums">{started ? players.length : `${confirmed.length}/${t.capacity}`}</span>
          </h2>
          {players.length === 0 ? (
            <p className="text-sm text-mute">Aún no hay inscritos.</p>
          ) : (
            <ol className="divide-y divide-line border-y border-line">
              {players.map((r, i) => (
                <li key={r.player.id} className="flex flex-col gap-2 py-2">
                  <div className="flex min-h-10 items-center gap-3">
                    <span className="w-5 text-right text-sm text-mute tabular-nums">{i + 1}</span>
                    <Avatar alias={r.player.alias} url={r.player.avatar_url} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-semibold ${r.status === "confirmed" ? "" : "text-mute line-through decoration-1"}`}>{r.player.alias}</span>
                      {r.status === "dropped" && <span className="block text-xs text-mute">Retirado</span>}
                      {r.status === "disqualified" && <span className="block text-xs text-danger">Descalificado</span>}
                      {r.status === "confirmed" && r.deck && <span className="block truncate text-xs text-mute">{r.deck}</span>}
                    </span>
                    <span className="text-sm text-mute tabular-nums">{r.player.elo}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {waitlist.length > 0 && !started && (
            <p className="text-sm text-mute">Lista de espera: {waitlist.map((r) => r.player.alias).join(", ")}</p>
          )}
        </section>
      )}

    </div>
  );
}
