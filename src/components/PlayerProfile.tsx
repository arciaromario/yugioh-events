import { Pencil, Trophy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EloChart } from "@/components/EloChart";
import { COVER_BLEED, COVER_FRAME, CoverArt, CoverBack, CoverIdentity } from "@/components/ProfileCover";
import { buttonClass } from "@/components/ui";
import { ordinal, winRate, type PlayerProfileData } from "@/lib/profile";
import type { Profile, RecentMatch } from "@/lib/types";

const dateFmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" });

/**
 * Player profile, read-only (RF-08). Shared by /perfil and /jugadores/[alias].
 * Editing lives on its own screen (/perfil/editar).
 */
export function PlayerProfile({ data, isOwn, back }: {
  data: PlayerProfileData;
  isOwn: boolean;
  /** Back link, drawn over the cover. */
  back?: { href: string; label: string };
}) {
  const { profile: p, stats: s, elo, tournaments, matches } = data;
  const played = s.wins + s.draws + s.losses;
  const rate = winRate(s);
  const last = elo.at(-1);

  return (
    <div className="flex flex-col gap-8">
      <ProfileCover profile={p} back={back} />
      {(p.bio || isOwn) && (
        <div className="-mt-4 flex flex-col gap-4">
          {p.bio && <p className="max-w-prose whitespace-pre-line">{p.bio}</p>}
          {isOwn && (
            <Link href="/perfil/editar" className={`${buttonClass("secondary")} self-stretch sm:self-start`}>
              <Pencil aria-hidden className="size-4" /> Editar perfil
            </Link>
          )}
        </div>
      )}

      {/* Elo */}
      <Section id="elo" title="Elo" divider={Boolean(p.bio || isOwn)}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-display text-5xl font-bold leading-none tabular-nums">{p.elo}</p>
            {last && (
              <p className="mt-2 text-sm text-mute">
                <Delta value={last.delta} /> en la última partida
              </p>
            )}
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-right text-sm">
            <dt className="text-mute">Ranking</dt>
            <dd className="font-semibold tabular-nums">{s.ranking_position ? ordinal(s.ranking_position) : "—"}</dd>
            <dt className="text-mute">Máximo</dt>
            <dd className="font-semibold tabular-nums">{p.peak_elo}</dd>
          </dl>
        </div>
        {!s.ranking_position && (
          <p className="text-sm text-mute">Entra al ranking al llegar a las partidas mínimas.</p>
        )}
        <EloChart points={elo} />
      </Section>

      {/* Matches */}
      <Section id="partidas" title="Partidas">
        <dl className="grid grid-cols-4 gap-2">
          <Figure label="Ganadas" value={s.wins} dot="bg-brand" />
          <Figure label="Empates" value={s.draws} dot="bg-gold" />
          <Figure label="Perdidas" value={s.losses} dot="bg-line" />
          <Figure label="Victorias" value={rate === null ? "—" : `${rate}%`} />
        </dl>
        {played > 0 && (
          <div className="flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
            <i className="bg-brand" style={{ width: `${(s.wins / played) * 100}%` }} />
            <i className="bg-gold" style={{ width: `${(s.draws / played) * 100}%` }} />
          </div>
        )}
        <h3 className="mt-2 text-sm font-semibold text-mute">Últimas partidas</h3>
        {matches.length === 0 ? (
          <p className="text-sm text-mute">
            {isOwn ? "Todavía no has jugado partidas. Reserva un puesto en un torneo para empezar." : "Todavía no ha jugado partidas."}
          </p>
        ) : (
          <ol className="divide-y divide-line border-y border-line">
            {matches.map((m) => <MatchRow key={m.id} m={m} />)}
          </ol>
        )}
      </Section>

      {/* Tournaments */}
      <Section id="torneos" title="Torneos">
        <dl className="grid grid-cols-3 gap-2">
          <Figure label="Jugados" value={s.tournaments_played} />
          <Figure label="Tops" value={s.tops} />
          <Figure
            label="Títulos"
            value={s.titles}
            icon={s.titles > 0 ? <Trophy aria-hidden className="size-4 text-gold" /> : null}
          />
        </dl>
        {tournaments.length === 0 ? (
          <p className="text-sm text-mute">{isOwn ? "Aún no has terminado ningún torneo." : "Aún no ha terminado ningún torneo."}</p>
        ) : (
          <ol className="divide-y divide-line border-y border-line">
            {tournaments.map((t) => (
              <li key={t.id}>
                <Link href={`/torneos/${t.id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-card">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{t.name}</span>
                    <span className="text-xs text-mute">{dateFmt.format(new Date(t.starts_at))}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                    {t.final_position === 1 && <Trophy aria-label="Campeón" className="size-4 text-gold" />}
                    <span className="font-display text-lg font-bold">{t.final_position ? ordinal(t.final_position) : "—"}</span>
                    <span className="text-sm text-mute">de {t.players}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}

function Section({ id, title, children, divider = true }: { id: string; title: string; children: ReactNode; divider?: boolean }) {
  return (
    <section aria-labelledby={`sec-${id}`} className={`flex flex-col gap-4 ${divider ? "border-t border-line pt-6" : ""}`}>
      <h2 id={`sec-${id}`} className="font-display text-xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Figure({ label, value, dot, icon }: { label: string; value: string | number; dot?: string; icon?: ReactNode }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="flex items-center gap-1.5 text-xs text-mute">
        {dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}
        {label}
      </dt>
      <dd className="inline-flex items-center gap-1 font-display text-2xl font-bold tabular-nums">{icon}{value}</dd>
    </div>
  );
}

function Delta({ value }: { value: number }) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "±";
  const tone = value > 0 ? "text-ok" : value < 0 ? "text-danger" : "text-mute";
  return <span className={`whitespace-nowrap font-semibold tabular-nums ${tone}`}>{sign}{Math.abs(value)}</span>;
}

const RESULT = {
  win: { letter: "V", label: "Victoria", tone: "bg-ok/12 text-ok" },
  draw: { letter: "E", label: "Empate", tone: "bg-gold/15 text-gold" },
  loss: { letter: "D", label: "Derrota", tone: "bg-danger/12 text-danger" },
} as const;

function MatchRow({ m }: { m: RecentMatch }) {
  const r = RESULT[m.my_games > m.their_games ? "win" : m.my_games < m.their_games ? "loss" : "draw"];
  return (
    <li className="relative grid min-h-14 grid-cols-[2rem_minmax(0,1fr)_auto_3rem] items-center gap-3 py-2 has-[a:hover]:bg-card">
      <span aria-label={r.label} className={`flex size-8 items-center justify-center rounded-md text-sm font-bold ${r.tone}`}>
        {r.letter}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          {m.rival ? (
            <Link href={`/jugadores/${encodeURIComponent(m.rival)}`} className="after:absolute after:inset-0">vs {m.rival}</Link>
          ) : "Bye"}
        </span>
        <span className="block truncate text-xs text-mute">{m.tournament} · {m.round}</span>
      </span>
      <span className="font-display font-bold tabular-nums">{m.my_games}-{m.their_games}</span>
      <span className="text-right text-sm"><Delta value={m.delta} /></span>
    </li>
  );
}

function ProfileCover({ profile: p, back }: { profile: Profile; back?: { href: string; label: string } }) {
  return (
    <header className={`${COVER_BLEED} ${COVER_FRAME}`}>
      <CoverArt alias={p.alias} url={p.avatar_url} />
      {back && <CoverBack {...back} />}
      <CoverIdentity alias={p.alias} displayName={p.display_name} deck={p.favorite_deck} />
    </header>
  );
}
