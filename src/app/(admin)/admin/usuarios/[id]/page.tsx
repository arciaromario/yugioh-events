import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/ActionButton";
import { Avatar } from "@/components/Avatar";
import { PlanBadge } from "@/components/PlanBadge";
import { StatusPill } from "@/components/StatusPill";
import { Empty } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/datetime";
import { loadBadges, loadPlans } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { ROLE_LABEL, type Profile, type TournamentStatus } from "@/lib/types";
import { UserActions } from "../UserActions";
import { resendInvite } from "../nuevo/actions";
import { GrantForm } from "../../suscripciones/GrantForm";
import { SubscriptionHistory, type SubscriptionRow } from "../../suscripciones/SubscriptionHistory";

type Account = { id: string; email: string | null; providers: string[]; created_at: string; last_sign_in_at: string | null };

const PROVIDER: Record<string, string> = { email: "Email y contraseña", google: "Google" };

/** Ficha de un usuario (RF-73): cuenta, rol, Elo y torneos, con las acciones de admin. */
export default async function UsuarioPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ invitado?: string }>;
}) {
  const { id } = await params;
  const { invitado } = await searchParams;
  const { supabase, user } = await getSessionProfile();
  const [{ data: p }, { data: accounts }, { data: regs }, { data: staff }, { data: subs }, { plans }, badges] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile & { created_at: string }>(),
    supabase.rpc("admin_user_accounts"),
    supabase.from("registrations").select("status, final_position, tournament:tournaments(id, name, status, starts_at)")
      .eq("player_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("tournament_staff").select("kind, tournament:tournaments(id, name, status, starts_at)").eq("user_id", id),
    supabase.from("subscriptions").select("id, plan_key, starts_at, ends_at, amount, note, cancelled_at, created_at")
      .eq("user_id", id).order("starts_at", { ascending: false }).limit(50),
    loadPlans(supabase),
    loadBadges(supabase, [id]),
  ]);
  if (!p) notFound();
  const account = ((accounts ?? []) as Account[]).find((a) => a.id === id);
  type T = { id: string; name: string; status: TournamentStatus; starts_at: string };
  const played = (regs ?? []) as unknown as { status: string; final_position: number | null; tournament: T }[];
  const organized = (staff ?? []) as unknown as { kind: "owner" | "co"; tournament: T }[];
  const me = user!.id === id;
  const history = (subs ?? []) as SubscriptionRow[];
  const badge = badges.get(id);
  const now = Date.now();
  const lastEnd = history.filter((s) => !s.cancelled_at && Date.parse(s.ends_at) > now)
    .map((s) => s.ends_at).sort().at(-1);
  const paid = plans.filter((x) => x.key !== "free" && x.is_active);
  const currentKey = badge?.key ?? "free";

  return (
    <div className="flex flex-col gap-8">
      {invitado && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-ok/40 bg-ok/10 p-3 text-sm">
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-ok" />
          Invitación enviada a {account?.email ?? "su correo"}. Cuando elija su contraseña podrá entrar.
        </p>
      )}
      <header className="flex items-center gap-4">
        <Avatar alias={p.alias} url={p.avatar_url} size={64} />
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 font-logo text-3xl font-bold tracking-tight"><span className="truncate">{p.alias}</span><PlanBadge badge={badge} size="lg" /></h1>
          <p className="text-sm text-mute">
            {ROLE_LABEL[p.role]}{p.is_active ? "" : " · cuenta desactivada"}{me ? " · eres tú" : ""}
          </p>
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
        {account?.email && !account.last_sign_in_at && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-mute">Aún no ha entrado nunca. Si no le llegó el correo o le caducó el enlace, reenvíale la invitación.</p>
            <ActionButton small icon="send" label="Reenviar invitación" pendingLabel="Enviando…"
              action={resendInvite.bind(null, p.id, account.email)} />
          </div>
        )}
      </section>

      <section aria-labelledby="sec-acciones" className="flex flex-col gap-3">
        <h2 id="sec-acciones" className="font-display text-xl font-bold">Rol y estado</h2>
        {me ? (
          <p className="text-sm text-mute">No puedes cambiar tu propio rol ni desactivar tu cuenta: pídeselo a otro admin.</p>
        ) : (
          <UserActions userId={p.id} alias={p.alias} active={p.is_active} role={p.role} />
        )}
      </section>

      {p.role !== "admin" && (
        <section aria-labelledby="sec-plan" className="flex flex-col gap-3">
          <div>
            <h2 id="sec-plan" className="font-display text-xl font-bold">Suscripción</h2>
            <p className="text-sm text-mute">
              {badge ? `Plan ${badge.name}${lastEnd ? ` hasta el ${formatDate(lastEnd)}` : " (en días de gracia)"}.` : "Plan gratuito."}
              {p.role === "organizer" && !badge && " Como organizador, necesita un plan de pago para crear torneos."}
            </p>
          </div>
          <GrantForm userId={p.id} plans={paid} current={currentKey} />
          {history.length > 0 && (
            <SubscriptionHistory rows={history} planNames={new Map(plans.map((x) => [x.key, x.name]))} />
          )}
        </section>
      )}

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
          <Link href={`/admin/torneos/${t.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card">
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
