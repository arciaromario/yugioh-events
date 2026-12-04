import { ArrowLeftRight, BadgeCheck, ChevronRight, Flame, ImagePlus, LogOut, Pencil, Settings, Swords, Trophy } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/actions";
import type { ReactNode } from "react";
import { Achievements } from "@/components/Achievements";
import { DeckSummaryCard } from "@/components/DeckSummaryCard";
import { EloChart } from "@/components/EloChart";
import { COVER_BLEED, COVER_FRAME, CoverArt, CoverIdentity } from "@/components/ProfileCover";
import { SocialBar } from "@/components/SocialBar";
import { PostGrid } from "@/components/posts/PostGrid";
import type { PostThumb } from "@/lib/posts";
import type { PlanColor } from "@/lib/plans";
import { buttonClass, linkClass } from "@/components/ui";
import type { Achievement } from "@/lib/achievements";
import type { CollectionSummary } from "@/lib/collection";
import { formatDate } from "@/lib/datetime";
import { ordinal, winRate, type PlayerProfileData } from "@/lib/profile";
import type { PlayerRecord, SocialState, WLD } from "@/lib/social";
import type { Profile, RecentMatch } from "@/lib/types";

/** Lo que añade la fase 4 al perfil: estadísticas, insignias, social y récord de decks. */
export interface ProfileExtras {
  record: PlayerRecord | null;
  achievements: Achievement[];
  social: SocialState;
  deckRecords: Map<string, WLD>;
  /** Resumen de su carpeta y cambios posibles conmigo (RF-99, RF-100); null si no aplica. */
  collection?: CollectionSummary | null;
}


/**
 * Perfil del jugador, solo lectura (RF-08). Lo comparten /perfil y /jugadores/[alias].
 * La edición está en su propia pantalla (/perfil/editar).
 */
export function PlayerProfile({ data, isOwn, h2h, extras, posts, badge }: {
  data: PlayerProfileData;
  isOwn: boolean;
  /** Tu balance contra este jugador (solo en perfiles ajenos), con el Elo que le has ganado. */
  h2h?: { wins: number; draws: number; losses: number; eloDiff: number } | null;
  extras: ProfileExtras;
  /** Sus publicaciones de fotos (RF-120): las más recientes y cuántas tiene. */
  posts?: { thumbs: PostThumb[]; total: number };
  /** Verificación de su plan de pago (RF-152). */
  badge?: { name: string; color: PlanColor } | null;
}) {
  const { profile: p, stats: s, elo, tournaments, matches, decks } = data;
  const played = s.wins + s.draws + s.losses;
  const rate = winRate(s);
  const last = elo.at(-1);

  return (
    <div className="flex flex-col gap-8">
      <ProfileCover profile={p} badge={badge} />
      <div className="-mt-4 flex flex-col gap-4">
        <SocialBar playerId={p.id} alias={p.alias} social={extras.social} isOwn={isOwn} />
      {(p.bio || isOwn) && (
        <div className="flex flex-col gap-4">
          {p.bio && <p className="max-w-prose whitespace-pre-line">{p.bio}</p>}
          {isOwn && (
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Link href="/perfil/editar" className={buttonClass("secondary")}>
                <Pencil aria-hidden className="size-4" /> Editar perfil
              </Link>
              <Link href="/perfil/opciones" className={buttonClass("secondary")}>
                <Settings aria-hidden className="size-4" /> Opciones
              </Link>
              {p.role !== "admin" && (
                <Link href="/perfil/plan" className={`${buttonClass("secondary")} col-span-2`}>
                  <BadgeCheck aria-hidden className="size-4" /> Mi plan
                </Link>
              )}
            </div>
          )}
        </div>
      )}
      </div>

      {h2h && (h2h.wins + h2h.draws + h2h.losses > 0) && (
        <Link href={`/jugadores/${encodeURIComponent(p.alias)}/cara-a-cara`}
          className="-mt-4 flex min-h-14 items-center gap-3 rounded-xl border border-line bg-card px-4 py-2 hover:border-brand">
          <Swords aria-hidden className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">Tu cara a cara con {p.alias}</span>
            <span className="text-mute tabular-nums">
              {h2h.wins} {h2h.wins === 1 ? "victoria" : "victorias"}{h2h.draws > 0 && ` · ${h2h.draws} ${h2h.draws === 1 ? "empate" : "empates"}`} · {h2h.losses} {h2h.losses === 1 ? "derrota" : "derrotas"}
              {" · "}<Delta value={h2h.eloDiff} /> de Elo
            </span>
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-mute" />
        </Link>
      )}

      {/* Publicaciones (RF-120) */}
      {posts && (posts.total > 0 || isOwn) && (
        <Section id="publicaciones" title="Publicaciones">
          {posts.total === 0 ? (
            <p className="text-sm text-mute">
              Aún no has publicado fotos.{" "}
              <Link href="/publicaciones/nueva" className="inline-flex items-center gap-1 font-semibold text-brand">
                <ImagePlus aria-hidden className="size-4" /> Publica la primera
              </Link>
            </p>
          ) : (
            <>
              <PostGrid thumbs={posts.thumbs.slice(0, 9)} label={`Publicaciones de ${p.alias}`} />
              {posts.total > 9 && (
                <Link href={`/jugadores/${encodeURIComponent(p.alias)}/publicaciones`} className={`${linkClass} -mt-1`}>
                  Ver las {posts.total} publicaciones <ChevronRight aria-hidden className="size-4" />
                </Link>
              )}
            </>
          )}
        </Section>
      )}

      {/* Elo */}
      <Section id="elo" title="Elo">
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

      {/* Partidas */}
      <Section id="partidas" title="Partidas">
        {/* Ya no hay empates; solo se muestran si los tuvo en torneos antiguos. */}
        <dl className={`grid gap-2 ${s.draws > 0 ? "grid-cols-4" : "grid-cols-3"}`}>
          <Figure label="Ganadas" value={s.wins} dot="bg-brand" />
          {s.draws > 0 && <Figure label="Empates" value={s.draws} dot="bg-gold" />}
          <Figure label="Perdidas" value={s.losses} dot="bg-line" />
          <Figure label="Victorias" value={rate === null ? "—" : `${rate}%`} />
        </dl>
        {played > 0 && (
          <div className="flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
            <i className="bg-brand" style={{ width: `${(s.wins / played) * 100}%` }} />
            <i className="bg-gold" style={{ width: `${(s.draws / played) * 100}%` }} />
          </div>
        )}
        {extras.record && <RecordTable r={extras.record} />}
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
        {matches.length > 0 && (
          <div className="-mt-1 flex flex-wrap justify-between gap-x-4">
            <Link href={`/jugadores/${encodeURIComponent(p.alias)}/partidas`} className={linkClass}>
              Ver todas las partidas <ChevronRight aria-hidden className="size-4" />
            </Link>
            <Link href={`/jugadores/${encodeURIComponent(p.alias)}/cara-a-cara`} className={linkClass}>
              <Swords aria-hidden className="size-4" /> Cara a cara
            </Link>
          </div>
        )}
      </Section>

      {/* Insignias (RF-96) */}
      <Section id="insignias" title="Insignias">
        <Achievements list={extras.achievements} isOwn={isOwn} />
      </Section>

      {/* Decks (RF-55): solo lectura para los demás; con su récord (RF-95) */}
      <Section id="decks" title="Decks">
        {decks.length === 0 ? (
          <p className="text-sm text-mute">
            {isOwn ? "Aún no tienes decks." : "Aún no ha creado ningún deck."}
            {isOwn && <> <Link href="/decks/nuevo" className="font-semibold text-brand">Crea el primero</Link>.</>}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {decks.map((d) => <li key={d.id}><DeckSummaryCard deck={d} record={extras.deckRecords.get(d.id)} /></li>)}
          </ul>
        )}
      </Section>
      {/* Carpeta (RF-99, RF-100) */}
      {extras.collection && <CollectionSection c={extras.collection} isOwn={isOwn} />}

      {/* Torneos */}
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
                    <span className="text-xs text-mute">{formatDate(t.starts_at)}</span>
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

      {isOwn && (
        <form action={signOut} className="border-t border-line pt-6">
          <button className={`${buttonClass("danger-outline")} w-full sm:w-auto`}>
            <LogOut aria-hidden className="size-4" /> Cerrar sesión
          </button>
        </form>
      )}
    </div>
  );
}

/** Victorias y derrotas en total, en torneos y en duelos, y las rachas (RF-93). */
function RecordTable({ r }: { r: PlayerRecord }) {
  const rows: [string, WLD][] = [["Total", r.all], ["Torneos", r.tournament], ["Duelos", r.duel]];
  const anyDraws = rows.some(([, x]) => x.draws > 0);
  const pct = (x: WLD) => {
    const n = x.wins + x.losses + x.draws;
    return n ? `${Math.round((x.wins / n) * 100)}%` : "—";
  };
  return (
    <div className="flex flex-col gap-3">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Victorias y derrotas por tipo de partida</caption>
        <thead className="text-xs text-mute">
          <tr>
            <th scope="col" className="py-1 text-left font-normal"><span className="sr-only">Tipo</span></th>
            <th scope="col" className="font-normal">Ganadas</th>
            <th scope="col" className="font-normal">Perdidas</th>
            {anyDraws && <th scope="col" className="font-normal">Empates</th>}
            <th scope="col" className="text-right font-normal">Victorias</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line">
          {rows.map(([label, x]) => (
            <tr key={label} className={label === "Total" ? "font-semibold" : ""}>
              <th scope="row" className="py-2 text-left font-semibold">{label}</th>
              <td className="text-center">{x.wins}</td>
              <td className="text-center">{x.losses}</td>
              {anyDraws && <td className="text-center">{x.draws}</td>}
              <td className="text-right">{pct(x)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <Flame aria-hidden className={`size-4 ${r.streak.kind === "win" ? "text-gold" : "text-mute"}`} />
          Racha actual:{" "}
          <span className="font-semibold tabular-nums">
            {r.streak.n === 0 || !r.streak.kind ? "ninguna" : `${r.streak.n} ${r.streak.kind === "win" ? (r.streak.n === 1 ? "victoria" : "victorias") : (r.streak.n === 1 ? "derrota" : "derrotas")}`}
          </span>
        </span>
        <span>Mejor racha: <span className="font-semibold tabular-nums">{r.best_streak} {r.best_streak === 1 ? "victoria" : "victorias"}</span></span>
      </p>
    </div>
  );
}

function CollectionSection({ c, isOwn }: { c: CollectionSummary; isOwn: boolean }) {
  const trades = c.they_have + c.they_want;
  return (
    <Section id="carpeta" title="Carpeta">
      <dl className="grid grid-cols-2 gap-2">
        <Figure label={isOwn ? "Cartas que tienes" : "Cartas que tiene"} value={c.have} />
        <Figure label={isOwn ? "Cartas que buscas" : "Cartas que busca"} value={c.want} />
        {!isOwn && <Figure label="Te puede dar" value={c.they_have} dot="bg-ok" />}
        {!isOwn && <Figure label="Le puedes dar" value={c.they_want} dot="bg-brand" />}
      </dl>
      {isOwn ? (
        <Link href="/cartas/carpeta" className={linkClass}>Ver mi carpeta</Link>
      ) : trades > 0 ? (
        <Link href="/cartas/carpeta?ver=cambios" className={`${linkClass} inline-flex items-center gap-1.5`}>
          <ArrowLeftRight aria-hidden className="size-4" /> Ver cambios posibles
        </Link>
      ) : (
        <p className="text-sm text-mute">Por ahora no tenéis cartas para cambiar.</p>
      )}
    </Section>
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

function ProfileCover({ profile: p, badge }: { profile: Profile; badge?: { name: string; color: PlanColor } | null }) {
  return (
    <header className={`${COVER_BLEED} ${COVER_FRAME}`}>
      <CoverArt alias={p.alias} url={p.avatar_url} />
      <CoverIdentity alias={p.alias} displayName={p.display_name} deck={p.favorite_deck} badge={badge} />
    </header>
  );
}
