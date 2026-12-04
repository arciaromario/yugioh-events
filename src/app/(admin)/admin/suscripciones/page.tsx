import { ChevronRight, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { PlanBadge } from "@/components/PlanBadge";
import { AreaHeader, Empty, linkClass } from "@/components/ui";
import { formatDate } from "@/lib/datetime";
import { loadBadges, loadPlans, monthsLabel } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { RequestActions } from "./RequestActions";
import { ResolvedNotice } from "./ResolvedNotice";

type Row = {
  id: string; user_id: string; plan_key: string; starts_at: string; ends_at: string; amount: number | null;
  created_at: string; player: { alias: string; avatar_url: string | null } | null;
};

const DAY = 86_400_000;
const money = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });
const monthLabel = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });

/**
 * Suscripciones (RF-147): quién tiene plan, quién vence pronto o está en días de gracia,
 * y lo cobrado por mes. Activar o renovar se hace desde la ficha de cada usuario.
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
      .select("id, user_id, plan_key, months, note, created_at, player:profiles!plan_requests_user_id_fkey(alias, avatar_url)")
      .eq("status", "pending").order("created_at"),
  ]);
  type Req = { id: string; user_id: string; plan_key: string; months: number; note: string | null; created_at: string;
    player: { alias: string; avatar_url: string | null } | null };
  const requests = (reqData ?? []) as unknown as Req[];
  const requesterPlans = await loadBadges(supabase, requests.map((r) => r.user_id));
  const rows = (data ?? []) as unknown as Row[];
  const grace = (settings?.subscription_grace_days ?? 3) * DAY;
  const now = Date.now();
  const plan = new Map(plans.map((p) => [p.key, p]));

  // Una fila por jugador: su suscripción que acaba más tarde.
  const latest = new Map<string, Row>();
  for (const r of rows) if (!latest.has(r.user_id)) latest.set(r.user_id, r);
  const current = [...latest.values()].filter((r) => Date.parse(r.ends_at) + grace > now);
  const active = current.filter((r) => Date.parse(r.ends_at) > now + 7 * DAY);
  const soon = current.filter((r) => Date.parse(r.ends_at) <= now + 7 * DAY)
    .sort((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));

  const months = new Map<string, number>();
  for (const r of rows) {
    if (r.amount === null) continue;
    const key = r.created_at.slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + Number(r.amount));
  }
  const income = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);

  const List = ({ items, label }: { items: Row[]; label: string }) => (
    <ul aria-label={label} className="divide-y divide-line rounded-xl border border-line">
      {items.map((r) => {
        const p = plan.get(r.plan_key);
        const ends = Date.parse(r.ends_at);
        const note = ends <= now ? `Venció el ${formatDate(r.ends_at)} · en días de gracia` : `Hasta el ${formatDate(r.ends_at)}`;
        return (
          <li key={r.id}>
            <Link href={`/admin/usuarios/${r.user_id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card">
              <Avatar alias={r.player?.alias ?? "?"} url={r.player?.avatar_url ?? null} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 font-semibold">
                  <span className="truncate">{r.player?.alias}</span>
                  {p?.color && <PlanBadge badge={{ name: p.name, color: p.color }} />}
                </span>
                <span className={`block text-xs ${ends <= now ? "font-semibold text-danger" : "text-mute"}`}>{p?.name} · {note}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-mute" />
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <AreaHeader title="Suscripciones"
        action={<Link href="/admin/suscripciones/planes" className={linkClass}><SlidersHorizontal aria-hidden className="size-4" /> Planes</Link>}>
        Aprueba las solicitudes de los jugadores aquí, o activa y renueva planes desde la ficha de cada usuario.
      </AreaHeader>

      <section aria-labelledby="sec-solicitudes" className="flex flex-col gap-3">
        <h2 id="sec-solicitudes" className="font-display text-xl font-bold">
          Solicitudes <span className="text-base font-normal text-mute">({requests.length})</span>
        </h2>
        <ResolvedNotice>
        {requests.length === 0 ? <Empty>No hay solicitudes pendientes.</Empty> : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {requests.map((r) => {
              const now_ = requesterPlans.get(r.user_id);
              const p = plan.get(r.plan_key);
              const renewal = now_?.key === r.plan_key;
              return (
                <li key={r.id} className="flex flex-col gap-3 px-4 py-3">
                  <Link href={`/admin/usuarios/${r.user_id}`} className="flex items-center gap-3">
                    <Avatar alias={r.player?.alias ?? "?"} url={r.player?.avatar_url ?? null} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.player?.alias}</span>
                      <span className="block text-xs text-mute">
                        {renewal ? "Renovar" : "Pide"} {p?.name} · {monthsLabel(r.months)}{p?.price_text ? ` · ${p.price_text}` : ""} · {formatDate(r.created_at)}
                      </span>
                      <span className="block text-xs text-mute">Ahora: {now_?.name ?? plans[0]?.name}</span>
                    </span>
                  </Link>
                  {r.note && <p className="text-sm">«{r.note}»</p>}
                  <RequestActions id={r.id} alias={r.player?.alias ?? "el jugador"} replaces={now_ && !renewal ? now_.name : null} />
                </li>
              );
            })}
          </ul>
        )}
        </ResolvedNotice>
      </section>

      <section aria-labelledby="sec-pronto" className="flex flex-col gap-3">
        <h2 id="sec-pronto" className="font-display text-xl font-bold">Vencen en 7 días o están en gracia</h2>
        {soon.length === 0 ? <Empty>Ninguna vence esta semana.</Empty> : <List items={soon} label="Vencen pronto" />}
      </section>

      <section aria-labelledby="sec-activas" className="flex flex-col gap-3">
        <h2 id="sec-activas" className="font-display text-xl font-bold">En vigor <span className="text-base font-normal text-mute">({current.length})</span></h2>
        {active.length === 0 ? <Empty>Nadie más tiene un plan de pago.</Empty> : <List items={active} label="Suscripciones en vigor" />}
      </section>

      <section aria-labelledby="sec-cobrado" className="flex flex-col gap-3">
        <h2 id="sec-cobrado" className="font-display text-xl font-bold">Cobrado por mes</h2>
        {income.length === 0 ? <Empty>Aún no hay importes anotados.</Empty> : (
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 rounded-xl border border-line bg-card p-4 text-sm">
            {income.map(([m, total]) => (
              <div key={m} className="contents">
                <dt className="first-letter:uppercase">{monthLabel.format(new Date(`${m}-15T12:00:00Z`))}</dt>
                <dd className="text-right font-semibold tabular-nums">{money.format(total)}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="text-xs text-mute">Suma de los importes anotados al activar o renovar, por el mes en que se anotaron.</p>
      </section>
    </div>
  );
}
