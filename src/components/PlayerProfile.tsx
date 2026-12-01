import { Trophy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { EloChart } from "@/components/EloChart";
import { Card } from "@/components/ui";
import { ordinal, winRate, type PlayerProfileData } from "@/lib/profile";

/** Perfil público de un jugador (RF-08). Lo usan /perfil y /jugadores/[alias]. */
export function PlayerProfile({ data }: { data: PlayerProfileData }) {
  const { profile: p, stats: s, elo, tournaments } = data;
  const rate = winRate(s);
  const lastDeltas = elo.slice(-8).reverse();

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-4">
        <Avatar alias={p.alias} url={p.avatar_url} size={72} />
        <div className="min-w-0">
          <h1 className="truncate font-display text-3xl font-bold tracking-tight">{p.alias}</h1>
          {p.display_name && <p className="truncate text-mute">{p.display_name}</p>}
          {p.favorite_deck && <p className="text-sm">Deck favorito: <b>{p.favorite_deck}</b></p>}
        </div>
      </header>
      {p.bio && <p className="whitespace-pre-line">{p.bio}</p>}

      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Elo" value={p.elo} />
        <Stat label="Ranking" value={s.ranking_position ? ordinal(s.ranking_position) : "—"} />
        <Stat label="Máximo" value={p.peak_elo} />
      </div>
      {!s.ranking_position && (
        <p className="-mt-2 text-xs text-mute">Entra al ranking al llegar a las partidas mínimas.</p>
      )}

      <Card>
        <h2 className="mb-2 font-display text-lg font-bold">Evolución del Elo</h2>
        <EloChart points={elo} />
        {lastDeltas.length > 0 && (
          <p className="mt-3 text-sm text-mute">
            Últimas partidas:{" "}
            {lastDeltas.map((h, i) => (
              <span key={i} className={`mr-2 inline-block whitespace-nowrap font-semibold tabular-nums ${h.delta >= 0 ? "text-ok" : "text-danger"}`}>
                {h.delta >= 0 ? "+" : ""}{h.delta}
              </span>
            ))}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">Partidas</h2>
        <div className="grid grid-cols-4 gap-2 text-center">
          <Mini label="Ganadas" value={s.wins} />
          <Mini label="Empates" value={s.draws} />
          <Mini label="Perdidas" value={s.losses} />
          <Mini label="Victorias" value={rate === null ? "—" : `${rate}%`} />
        </div>
        {rate !== null && (
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>
            <i className="bg-brand" style={{ width: `${(s.wins / (s.wins + s.draws + s.losses)) * 100}%` }} />
            <i className="bg-gold" style={{ width: `${(s.draws / (s.wins + s.draws + s.losses)) * 100}%` }} />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">Torneos</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <Mini label="Jugados" value={s.tournaments_played} />
          <Mini label="Tops" value={s.tops} />
          <Mini label="Ganados" value={s.titles} icon={s.titles > 0 ? <Trophy aria-hidden className="size-4 text-gold" /> : null} />
        </div>
        {tournaments.length > 0 && (
          <ol className="mt-4 divide-y divide-line border-t border-line">
            {tournaments.map((t) => (
              <li key={t.id}>
                <Link href={`/torneos/${t.id}`} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{t.name}</span>
                    <span className="text-xs text-mute">
                      {new Date(t.starts_at).toLocaleDateString("es", { dateStyle: "medium" })}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className={`font-display text-lg font-bold ${t.final_position === 1 ? "text-gold" : ""}`}>
                      {t.final_position ? ordinal(t.final_position) : "—"}
                    </span>
                    <span className="text-sm text-mute"> de {t.players}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-3">
      <p className="font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-mute">{label}</p>
    </Card>
  );
}

function Mini({ label, value, icon }: { label: string; value: string | number; icon?: ReactNode }) {
  return (
    <div>
      <p className="inline-flex items-center gap-1 font-display text-xl font-bold tabular-nums">{icon}{value}</p>
      <p className="text-xs text-mute">{label}</p>
    </div>
  );
}
