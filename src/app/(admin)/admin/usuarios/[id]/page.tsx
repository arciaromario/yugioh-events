import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { StatusPill } from "@/components/StatusPill";
import { Empty, linkClass } from "@/components/ui";
import { formatDateTime } from "@/lib/datetime";
import { getSessionProfile } from "@/lib/supabase/server";
import { ROLE_LABEL, type Profile, type TournamentStatus } from "@/lib/types";
import { UserActions } from "../UserActions";

type Account = { id: string; email: string | null; providers: string[]; created_at: string; last_sign_in_at: string | null };

const PROVIDER: Record<string, string> = { email: "Email y contraseña", google: "Google" };

/** Ficha de un usuario (RF-73): cuenta, rol, Elo y torneos, con las acciones de admin. */
export default async function UsuarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getSessionProfile();
  const [{ data: p }, { data: accounts }, { data: regs }, { data: staff }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile & { created_at: string }>(),
    supabase.rpc("admin_user_accounts"),
    supabase.from("registrations").select("status, final_position, tournament:tournaments(id, name, status, starts_at)")
      .eq("player_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("tournament_staff").select("kind, tournament:tournaments(id, name, status, starts_at)").eq("user_id", id),
  ]);
  if (!p) notFound();
  const account = ((accounts ?? []) as Account[]).find((a) => a.id === id);
  type T = { id: string; name: string; status: TournamentStatus; starts_at: string };
  const played = (regs ?? []) as unknown as { status: string; final_position: number | null; tournament: T }[];
  const organized = (staff ?? []) as unknown as { kind: "owner" | "co"; tournament: T }[];
  const me = user!.id === id;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center gap-4">
        <Avatar alias={p.alias} url={p.avatar_url} size={64} />
        <div className="min-w-0">
          <h1 className="truncate font-logo text-3xl font-bold tracking-tight">{p.alias}</h1>
          <p className="text-sm text-mute">
            {ROLE_LABEL[p.role]}{p.is_active ? "" : " · cuenta desactivada"}{me ? " · eres tú" : ""}
          </p>
          <Link href={`/jugadores/${encodeURIComponent(p.alias)}`} className={linkClass}>
            Perfil público <ExternalLink aria-hidden className="size-4" />
          </Link>
        </div>
      </header>

      <section aria-labelledby="sec-cuenta" className="flex flex-col gap-3">
        <h2 id="sec-cuenta" className="font-display text-xl font-bold">Cuenta</h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card p-4 text-sm">
          <dt className="text-mute">Email</dt><dd className="break-all">{account?.email ?? "—"}</dd>
          <dt className="text-mute">Acceso</dt><dd>{account?.providers.map((x) => PROVIDER[x] ?? x).join(", ") || "—"}</dd>
          <dt className="text-mute">Alta</dt><dd>{formatDateTime(account?.created_at ?? p.created_at)}</dd>
          <dt className="text-mute">Último acceso</dt><dd>{account?.last_sign_in_at ? formatDateTime(account.last_sign_in_at) : "Nunca"}</dd>
          <dt className="text-mute">Elo</dt><dd className="tabular-nums">{p.elo} (máximo {p.peak_elo}) · {p.matches_played} partidas</dd>
        </dl>
      </section>

      <section aria-labelledby="sec-acciones" className="flex flex-col gap-3">
        <h2 id="sec-acciones" className="font-display text-xl font-bold">Rol y estado</h2>
        {me ? (
          <p className="text-sm text-mute">No puedes cambiar tu propio rol ni desactivar tu cuenta: pídeselo a otro admin.</p>
        ) : (
          <UserActions userId={p.id} alias={p.alias} active={p.is_active} role={p.role} />
        )}
      </section>

      <section aria-labelledby="sec-organiza" className="flex flex-col gap-3">
        <h2 id="sec-organiza" className="font-display text-xl font-bold">Torneos que organiza</h2>
        {organized.length === 0 ? <Empty>No organiza ningún torneo.</Empty> : (
          <TournamentLinks items={organized.map((o) => ({ t: o.tournament, note: o.kind === "owner" ? "Dueño" : "Co-organizador" }))} />
        )}
      </section>

      <section aria-labelledby="sec-juega" className="flex flex-col gap-3">
        <h2 id="sec-juega" className="font-display text-xl font-bold">Torneos que juega</h2>
        {played.length === 0 ? <Empty>No se ha inscrito en ningún torneo.</Empty> : (
          <TournamentLinks items={played.map((r) => ({
            t: r.tournament,
            note: r.final_position ? `${r.final_position}.º` : r.status === "waitlist" ? "En espera" : r.status === "dropped" ? "Retirado" : r.status === "disqualified" ? "Descalificado" : "",
          }))} />
        )}
      </section>
    </div>
  );
}

function TournamentLinks({ items }: { items: { t: { id: string; name: string; status: TournamentStatus; starts_at: string }; note: string }[] }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {items.map(({ t, note }) => (
        <li key={t.id}>
          <Link href={`/organizar/torneos/${t.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{t.name}</span>
              <span className="text-xs text-mute">{formatDateTime(t.starts_at)}{note ? ` · ${note}` : ""}</span>
            </span>
            <StatusPill status={t.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
