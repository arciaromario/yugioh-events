import { AlertTriangle, ArrowRight, BadgePercent, ChevronRight, Clock, Inbox, RotateCw, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { PlanBadge } from "@/components/PlanBadge";
import { AreaHeader, Empty, buttonClass } from "@/components/ui";
import { formatDate, formatRelative } from "@/lib/datetime";
import { loadBadges, loadPlans, monthsLabel, type Plan } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { RequestActions } from "./RequestActions";
import { ResolvedNotice } from "./ResolvedNotice";

type Row = {
  id: string; user_id: string; plan_key: string; starts_at: string; ends_at: string; amount: number | null;
  created_at: string; player: { alias: string; avatar_url: string | null } | null;
};
type Req = {
  id: string; user_id: string; plan_key: string; months: number; note: string | null; created_at: string; promo: string | null;
  player: { alias: string; avatar_url: string | null } | null;
};

const DAY = 86_400_000;
const money = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
const monthLabel = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });
const monthShort = new Intl.DateTimeFormat("es", { month: "short", year: "numeric" });
const daysLabel = (d: number) => (d === 1 ? "1 día" : `${d} días`);

/**
 * Suscripciones (RF-147, RF-162): resumen en cifras, solicitudes por aprobar, quién vence
 * pronto o está en días de gracia, quién tiene plan y lo cobrado por mes. Activar o renovar
 * a mano se hace desde la ficha de cada usuario.
 */
export default async function SuscripcionesPage() {
  const { supabase } = await getSessionProfile();
  const [{ plans }, { data }, { data: settings }, { data: reqData }] = await Promise.all([
    loadPlans(supabase),
    supabase.from("subscriptions")
      .select("id, user_id, plan_key, starts_at, ends_at, amount, created_at, player:profiles!subscriptions_user_id_fkey(alias, avatar_url)")
      .is("cancelled_at", null).order("ends_at", { ascending: false }).limit(1000),
    supabase.from("app_settings").select("subscription_grace_days").eq("id", 1).single(),
    supabase.from("plan_requests")
      .select("id, user_id, plan_key, months, note, created_at, promo, player:profiles!plan_requests_user_id_fkey(alias, avatar_url)")
      .eq("status", "pending").order("created_at"),
  ]);
  const requests = (reqData ?? []) as unknown as Req[];
  const requesterPlans = await loadBadges(supabase, requests.map((r) => r.user_id));
  const rows = (data ?? []) as unknown as Row[];
  const grace = (settings?.subscription_grace_days ?? 3) * DAY;
  const now = Date.now();
  const plan = new Map(plans.map((p) => [p.key, p]));
  const free = plans[0];

  // Una fila por jugador: su suscripción que acaba más tarde.
  const latest = new Map<string, Row>();
  for (const r of rows) if (!latest.has(r.user_id)) latest.set(r.user_id, r);
  const current = [...latest.values()].filter((r) => Date.parse(r.ends_at) + grace > now)
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));
  const soon = current.filter((r) => Date.parse(r.ends_at) <= now + 7 * DAY);
  const active = current.filter((r) => Date.parse(r.ends_at) > now + 7 * DAY);
  const inGrace = soon.filter((r) => Date.parse(r.ends_at) <= now).length;
  const perPlan = plans.filter((p) => p.key !== free?.key)
    .map((p) => ({ plan: p, count: current.filter((r) => r.plan_key === p.key).length }))
    .filter((x) => x.count > 0);

  const months = new Map<string, number>();
  for (const r of rows) {
    if (r.amount === null) continue;
    const key = r.created_at.slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + Number(r.amount));
  }
  const income = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  const maxIncome = Math.max(1, ...income.map(([, v]) => v));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthName = (m: string) => monthShort.format(new Date(`${m}-15T12:00:00Z`));

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <AreaHeader title="Suscripciones"
        action={<Link href="/admin/suscripciones/planes" className={buttonClass("secondary")}><SlidersHorizontal aria-hidden className="size-4" /> Planes</Link>}>
        Aprueba las solicitudes de los jugadores aquí, o activa y renueva planes desde la ficha de cada usuario.
      </AreaHeader>

      <section aria-label="Resumen" className="-mt-2">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Por aprobar" value={requests.length} href="#sec-solicitudes" tone={requests.length ? "brand" : undefined}
            sub={requests.length ? `desde ${formatRelative(requests[0].created_at, now)}` : "al día"} />
          <Stat label="Con plan" value={current.length} href="#sec-activas"
            sub={perPlan.length ? perPlan.map((x) => `${x.count} ${shortName(x.plan)}`).join(" · ") : "nadie aún"} />
          <Stat label="Vencen pronto" value={soon.length} href="#sec-pronto" tone={inGrace ? "danger" : soon.length ? "gold" : undefined}
            sub={inGrace ? `${inGrace} en gracia` : "en 7 días"} />
          <Stat label={`Cobrado en ${monthLabel.format(new Date()).split(" ")[0]}`} value={money.format(months.get(thisMonth) ?? 0)} href="#sec-cobrado"
            sub="importes anotados" />
        </ul>
      </section>

      <section aria-labelledby="sec-solicitudes" className="flex flex-col gap-3">
        <SectionTitle id="sec-solicitudes" count={requests.length}>Solicitudes</SectionTitle>
        <ResolvedNotice>
          {requests.length === 0 ? (
            <Empty icon={Inbox} title="Sin solicitudes">Cuando un jugador pida un plan desde su perfil, aparecerá aquí para que lo apruebes.</Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {requests.map((r) => {
                const now_ = requesterPlans.get(r.user_id);
                const from = now_ ? plan.get(now_.key) : free;
                const to = plan.get(r.plan_key);
                const renewal = now_?.key === r.plan_key;
                return (
                  <li key={r.id} className="flex flex-col gap-3 rounded-xl border border-line p-4">
                    <div className="flex items-center gap-3">
                      <Avatar alias={r.player?.alias ?? "?"} url={r.player?.avatar_url ?? null} />
                      <Link href={`/admin/usuarios/${r.user_id}`} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold hover:underline">
                        <span className="truncate">{r.player?.alias}</span>
                      </Link>
                      <time dateTime={r.created_at} title={formatDate(r.created_at)} className="shrink-0 text-xs text-mute">
                        {formatRelative(r.created_at, now)}
                      </time>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {renewal ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-2.5 py-1 font-semibold text-brand">
                          <RotateCw aria-hidden className="size-3.5" /> Renueva
                        </span>
                      ) : (
                        <>
                          <PlanChip plan={from} muted />
                          <ArrowRight aria-hidden className="size-4 text-mute" /><span className="sr-only">pasa a</span>
                        </>
                      )}
                      <PlanChip plan={to} />
                    </div>
                    <p className="text-sm">
                      <span className="font-semibold">{monthsLabel(r.months)}</span>
                      {!r.promo && to?.price_text && <span className="text-mute"> · {to.price_text}</span>}
                    </p>
                    {r.promo && (
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
                        <BadgePercent aria-hidden className="size-4 shrink-0" /> Con la promoción {r.promo}
                      </p>
                    )}
                    {r.note && (
                      <blockquote className="rounded-lg bg-card px-3 py-2 text-sm">
                        <span className="sr-only">Mensaje: </span>«{r.note}»
                      </blockquote>
                    )}
                    <RequestActions id={r.id} alias={r.player?.alias ?? "el jugador"} replaces={now_ && !renewal ? now_.name : null} />
                  </li>
                );
              })}
            </ul>
          )}
        </ResolvedNotice>
      </section>

      <section aria-labelledby="sec-pronto" className="flex flex-col gap-3">
        <SectionTitle id="sec-pronto" count={soon.length}>Vencen en 7 días o están en gracia</SectionTitle>
        {soon.length === 0 ? <Empty>Ninguna vence esta semana.</Empty> : <SubList items={soon} plan={plan} now={now} grace={grace} label="Vencen pronto" />}
      </section>

      <section aria-labelledby="sec-activas" className="flex flex-col gap-3">
        <SectionTitle id="sec-activas" count={active.length}>En vigor</SectionTitle>
        {active.length === 0
          ? <Empty>{soon.length ? "El resto de planes vence esta semana: están arriba." : "Nadie tiene un plan de pago."}</Empty>
          : <SubList items={active} plan={plan} now={now} grace={grace} label="Suscripciones en vigor" />}
      </section>

      <section aria-labelledby="sec-cobrado" className="flex flex-col gap-3">
        <SectionTitle id="sec-cobrado">Cobrado por mes</SectionTitle>
        {income.length === 0 ? <Empty>Aún no hay importes anotados.</Empty> : (
          <div className="overflow-hidden rounded-xl border border-line bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">Importes anotados por mes, los últimos 6 meses con cobros</caption>
            <thead className="sr-only">
              <tr><th scope="col">Mes</th><th scope="col">Proporción</th><th scope="col">Importe</th></tr>
            </thead>
            <tbody>
              {income.map(([m, total]) => (
                <tr key={m}>
                  <th scope="row" className="w-24 py-2.5 pl-4 text-left font-normal whitespace-nowrap first-letter:uppercase">
                    {monthName(m)}
                  </th>
                  <td className="px-3 py-2" aria-hidden>
                    <span className="block h-2 rounded-full bg-line/50">
                      <span className="block h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, (total / maxIncome) * 100)}%` }} />
                    </span>
                  </td>
                  <td className="w-16 py-2 pr-4 text-right font-semibold tabular-nums">{money.format(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        <p className="text-xs text-mute">Suma de los importes anotados al activar o renovar, por el mes en que se anotaron.</p>
      </section>
    </div>
  );
}

/** «Duelista Experto» → «Experto»: en el resumen sobra el apellido común. */
function shortName(p: Plan) {
  return p.name.replace(/^Duelista\s+/i, "");
}

function SectionTitle({ id, count, children }: { id: string; count?: number; children: ReactNode }) {
  return (
    <h2 id={id} className="flex scroll-mt-20 items-baseline gap-2 font-display text-xl font-bold">
      {children}
      {count !== undefined && <span className="text-base font-normal tabular-nums text-mute">{count}</span>}
    </h2>
  );
}

const TONE = { brand: "border-brand/40 bg-brand/5", gold: "border-gold/40 bg-gold/5", danger: "border-danger/40 bg-danger/5" };

/** Cifra del resumen; toda la tarjeta lleva a su sección. */
function Stat({ label, value, sub, href, tone }: {
  label: string; value: number | string; sub: string; href: string; tone?: keyof typeof TONE;
}) {
  return (
    <li>
      <a href={href} className={`flex h-full min-h-24 flex-col justify-between gap-1 rounded-xl border p-3 hover:border-brand ${tone ? TONE[tone] : "border-line"}`}>
        <span className="text-xs font-semibold text-mute">{label}</span>
        <span className="font-display text-3xl font-bold tabular-nums">{value}</span>
        <span className="text-xs text-pretty text-mute">{sub}</span>
      </a>
    </li>
  );
}

function PlanChip({ plan, muted = false }: { plan?: Plan; muted?: boolean }) {
  if (!plan) return null;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${muted ? "border-line text-mute" : "border-line bg-card"}`}>
      {plan.color && !muted && <PlanBadge badge={{ name: plan.name, color: plan.color }} />}
      {plan.name}
    </span>
  );
}

/** Lista de suscripciones: jugador, plan, fecha de fin y los días que le quedan (o en gracia). */
function SubList({ items, plan, now, grace, label }: {
  items: Row[]; plan: Map<string, Plan>; now: number; grace: number; label: string;
}) {
  return (
    <ul aria-label={label} className="divide-y divide-line rounded-xl border border-line">
      {items.map((r) => {
        const p = plan.get(r.plan_key);
        const ends = Date.parse(r.ends_at);
        const expired = ends <= now;
        const left = Math.ceil((ends - now) / DAY);
        const graceLeft = Math.max(1, Math.ceil((ends + grace - now) / DAY));
        return (
          <li key={r.id}>
            <Link href={`/admin/usuarios/${r.user_id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-card">
              <Avatar alias={r.player?.alias ?? "?"} url={r.player?.avatar_url ?? null} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-semibold">
                  <span className="truncate">{r.player?.alias}</span>
                  {p?.color && <PlanBadge badge={{ name: p.name, color: p.color }} />}
                </span>
                <span className="block truncate text-xs text-mute">
                  {p ? shortName(p) : r.plan_key} · {expired ? "venció el" : "hasta el"} {formatDate(r.ends_at)}
                </span>
              </span>
              {expired ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-danger">
                  <AlertTriangle aria-hidden className="size-3.5" /> Gracia: {daysLabel(graceLeft)}
                </span>
              ) : left <= 7 ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-gold">
                  <Clock aria-hidden className="size-3.5" /> {daysLabel(left)}
                </span>
              ) : (
                <span className="shrink-0 text-xs tabular-nums text-mute">{daysLabel(left)}</span>
              )}
              <ChevronRight aria-hidden className="size-5 shrink-0 text-mute" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
