import { BadgeCheck, BadgePercent, CalendarClock, Check, CircleX, Hourglass, Minus, Shield, Wallet } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { WebOnly } from "@/components/WebOnly";
import { formatDate } from "@/lib/datetime";
import { activePromo, formatFeature, loadMyPlan, loadMyRequest, loadPlans, monthsLabel, type Feature, type Plan, type PlanColor } from "@/lib/plans";
import { PAYABLE_NOTIFICATIONS } from "@/lib/notifications";
import { getSessionProfile } from "@/lib/supabase/server";
import { cancelPlanRequest } from "./actions";
import { ChoosePlanButton, PlanRequestProvider } from "./PlanRequest";

const DAY = 86_400_000;

/** Tinte de cada plan: borde, fondo suave y texto. Sin color (el gratis), los neutros. */
const TINT: Record<PlanColor | "none", { box: string; text: string; tile: string }> = {
  brand: { box: "border-brand/50 bg-brand/5", text: "text-brand", tile: "bg-brand/15 text-brand" },
  gold: { box: "border-gold/50 bg-gold/5", text: "text-gold", tile: "bg-gold/15 text-gold" },
  none: { box: "border-line bg-card", text: "text-mute", tile: "bg-line/60 text-mute" },
};

/**
 * Plan (RF-149, RF-161): tu plan y cuándo vence, una tarjeta por plan con lo que incluye y,
 * en la web, pedir uno: «Elegir» o «Renovar» abren un panel con ese plan marcado, cómo pagar
 * y la solicitud. Pedir y pagar solo en la web: Google Play no deja cobrar por fuera (RF-159).
 */
export default async function MiPlanPage() {
  const { supabase, user } = await getSessionProfile();
  const [{ plans, features }, { data: settings }, request, { data: kindPlans }] = await Promise.all([
    loadPlans(supabase),
    supabase.from("app_settings").select("payment_instructions, subscription_grace_days").eq("id", 1).single(),
    loadMyRequest(supabase, user!.id),
    supabase.from("notification_kind_plans").select("kind, min_plan"),
  ]);
  // Avisos de pago (RF-155): cada plan incluye los de su plan mínimo o inferior.
  const labels = new Map(PAYABLE_NOTIFICATIONS.flatMap((g) => g.items).map((i) => [i.kind, i.label]));
  const sortOf = (k: string) => plans.find((p) => p.key === k)?.sort ?? 0;
  const paidAlerts = (kindPlans ?? []).map((r) => ({ label: labels.get(r.kind) ?? r.kind, sort: sortOf(r.min_plan) }));
  const alertsFor = (p: Plan) => paidAlerts.filter((a) => a.sort <= p.sort).map((a) => a.label);
  const mine = await loadMyPlan(supabase, plans);
  const visible = plans.filter((p) => p.is_active || p.key === mine.plan.key);
  const now = Date.now();
  const days = mine.ends_at ? Math.max(0, Math.ceil((Date.parse(mine.ends_at) - now) / DAY)) : null;
  const paid = plans.filter((p) => p.key !== "free" && p.is_active);
  const planName = (k: string) => plans.find((p) => p.key === k)?.name ?? k;
  const pending = request?.status === "pending";
  const canRequest = !pending && paid.length > 0;
  const tint = TINT[mine.plan.color ?? "none"];
  const notes = features.filter((f) => f.description);

  return (
    <PlanRequestProvider
      plans={paid.map((p) => ({ key: p.key, name: p.name, price_text: activePromo(p)?.price ?? p.price_text }))}
      current={mine.plan.key}
      instructions={settings?.payment_instructions ?? ""}
    >
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Plan</h1>

      <section aria-labelledby="sec-actual" className={`flex flex-col gap-3 rounded-2xl border p-5 ${tint.box}`}>
        <div className="flex items-center gap-3">
          <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${tint.tile}`}>
            {mine.plan.color ? <BadgeCheck aria-hidden className="size-7" /> : <Shield aria-hidden className="size-6" />}
          </span>
          <div className="min-w-0">
            <p id="sec-actual" className="text-sm text-mute">Tu plan</p>
            <p className="font-display text-2xl leading-tight font-bold tracking-tight text-balance">{mine.plan.name}</p>
          </div>
        </div>
        {mine.ends_at && !mine.in_grace && (
          <p className="flex items-center gap-2 text-sm">
            <CalendarClock aria-hidden className="size-4 shrink-0 text-mute" />
            Hasta el {formatDate(mine.ends_at)} · {days === 1 ? "queda 1 día" : `quedan ${days} días`}
          </p>
        )}
        {mine.in_grace && mine.grace_until && (
          <p role="status" className="flex items-start gap-2 text-sm font-medium text-danger">
            <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0" />
            Venció el {formatDate(mine.ends_at!)}. Conservas las ventajas hasta el {formatDate(mine.grace_until)}; después vuelves al plan {plans[0]?.name}.
          </p>
        )}
        {mine.plan.key === "free" ? (
          <p className="text-sm text-mute">
            Gratis y para siempre. Con un plan de pago publicas fotos, tienes más decks y puedes organizar torneos.
          </p>
        ) : (
          mine.plan.description && <p className="text-sm text-mute">{mine.plan.description}</p>
        )}
        {canRequest && mine.plan.key !== "free" && (mine.in_grace || (days !== null && days <= 7)) && (
          <WebOnly>
            <ChoosePlanButton plan={mine.plan.key} className="self-start">Renovar</ChoosePlanButton>
          </WebOnly>
        )}
      </section>

      {pending && (
        <section aria-labelledby="sec-solicitud" role="status" className="-mt-4 flex flex-col gap-2 rounded-2xl border border-brand/40 bg-brand/5 p-5">
          <h2 id="sec-solicitud" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
            <Hourglass aria-hidden className="size-5 text-brand" /> Solicitud pendiente
          </h2>
          <p className="text-sm">
            Pediste el plan {planName(request.plan_key)} por {monthsLabel(request.months)} el {formatDate(request.created_at)}.
            {request.promo && <> Con la promoción <span className="font-semibold">{request.promo}</span>.</>}
            Te avisaremos cuando el administrador la revise.
          </p>
          {request.note && <p className="text-sm text-mute">«{request.note}»</p>}
          <div className="self-start">
            <ActionButton small icon="cancel" label="Retirar solicitud" pendingLabel="Retirando…" action={cancelPlanRequest.bind(null, request.id)} />
          </div>
        </section>
      )}
      {/* Pagar sigue a la vista mientras la solicitud espera: es lo que falta por hacer. */}
      {pending && (
        <WebOnly>
          <PaymentInfo instructions={settings?.payment_instructions ?? ""} grace={settings?.subscription_grace_days ?? 3} />
        </WebOnly>
      )}
      {request?.status === "rejected" && request.resolved_at && Date.parse(request.resolved_at) > now - 30 * DAY && (
        <p role="status" className="-mt-4 flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
          <span>
            No se aprobó tu solicitud del plan {planName(request.plan_key)} ({formatDate(request.resolved_at)}).
            {request.admin_note && ` Motivo: ${request.admin_note}`}
          </span>
        </p>
      )}

      <section aria-labelledby="sec-planes" className="flex flex-col gap-4">
        <div>
          <h2 id="sec-planes" className="font-display text-xl font-bold tracking-tight">Planes</h2>
          <p className="text-sm text-mute">Lo que incluye cada uno. Las ventajas empiezan cuando el administrador aprueba tu solicitud.</p>
        </div>
        <ul className="flex flex-col gap-4">
          {visible.map((p) => (
            <li key={p.key}>
              <PlanCard plan={p} features={features} alerts={paidAlerts.length ? alertsFor(p) : null} current={p.key === mine.plan.key} canChoose={canRequest && p.key !== "free" && p.is_active} />
            </li>
          ))}
        </ul>
        {notes.length > 0 && (
          <dl className="flex flex-col gap-1 text-xs text-mute">
            {notes.map((f) => (
              <div key={f.key}>
                <dt className="inline font-semibold">{f.name}:</dt> <dd className="inline">{f.description}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {!pending && (
        <p className="-mt-4 text-xs text-mute">
          Si un plan vence, tienes {settings?.subscription_grace_days ?? 3} días de gracia con las mismas ventajas. Después no se borra nada.
        </p>
      )}
    </div>
    </PlanRequestProvider>
  );
}

/** Cómo pagar, mientras la solicitud espera a que el administrador confirme el pago. */
function PaymentInfo({ instructions, grace }: { instructions: string; grace: number }) {
  return (
    <section aria-labelledby="sec-pagar" className="-mt-4 flex flex-col gap-2 rounded-2xl border border-line p-5">
      <h2 id="sec-pagar" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
        <Wallet aria-hidden className="size-5 text-brand" /> Cómo pagar
      </h2>
      <p className="text-sm whitespace-pre-line">{instructions}</p>
      <p className="text-xs text-mute">Si vence, tienes {grace} días de gracia con las mismas ventajas. Después no se borra nada.</p>
    </section>
  );
}

/** Tarjeta de un plan: nombre, precio y cada ventaja con su valor; la tuya va marcada. */
function PlanCard({ plan, features, alerts, current, canChoose }: {
  plan: Plan; features: Feature[]; alerts: string[] | null; current: boolean; canChoose: boolean;
}) {
  const tint = TINT[plan.color ?? "none"];
  const promo = plan.key === "free" ? null : activePromo(plan);
  return (
    <article
      aria-labelledby={`plan-${plan.key}`}
      className={`flex flex-col gap-4 rounded-2xl border p-5 ${current ? "border-brand ring-1 ring-brand" : plan.color ? tint.box : "border-line"}`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`plan-${plan.key}`} className="flex items-center gap-1.5 font-display text-lg leading-tight font-bold tracking-tight">
            {plan.color && <BadgeCheck aria-hidden className={`size-5 shrink-0 ${tint.text}`} />}
            {plan.name}
          </h3>
          {promo?.price ? (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums">{promo.price}</span>
              {plan.price_text && <s className="text-sm text-mute tabular-nums"><span className="sr-only">Antes </span>{plan.price_text}</s>}
            </p>
          ) : plan.price_text && <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{plan.price_text}</p>}
        </div>
        {current && <span className="shrink-0 rounded-full bg-brand-solid px-2.5 py-1 text-xs font-semibold text-on-brand">Tu plan</span>}
      </header>
      {promo && (
        <p className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2.5 py-1 font-semibold text-ok">
            <BadgePercent aria-hidden className="size-4" /> {promo.label ?? "Promoción"}
          </span>
          {promo.ends_at && <span className="text-mute">Hasta el {formatDate(promo.ends_at)}</span>}
        </p>
      )}
      {plan.description && <p className="-mt-2 text-sm text-mute">{plan.description}</p>}
      <ul className="flex flex-col divide-y divide-line border-y border-line text-sm">
        {features.map((f) => {
          const v = formatFeature(f, plan.values[f.key] === undefined ? 0 : plan.values[f.key]);
          const off = v === "No";
          return (
            <li key={f.key} className={`flex min-h-10 items-center justify-between gap-3 py-2 ${off ? "text-mute" : ""}`}>
              <span>{f.name}</span>
              {v === "Sí" ? (
                <span className="flex items-center text-ok"><Check aria-hidden className="size-5" /><span className="sr-only">Sí</span></span>
              ) : off ? (
                <span className="flex items-center"><Minus aria-hidden className="size-5" /><span className="sr-only">No</span></span>
              ) : (
                <span className="font-semibold tabular-nums">{v}</span>
              )}
            </li>
          );
        })}
      </ul>
      {alerts && (
        <p className={`-mt-2 text-sm ${alerts.length ? "" : "text-mute"}`}>
          {alerts.length ? <><span className="font-semibold">Avisos extra:</span> {alerts.join(", ")}.</> : "Sin los avisos de los planes de pago."}
        </p>
      )}
      {canChoose && (
        <WebOnly>
          <ChoosePlanButton plan={plan.key} variant={current ? "secondary" : "primary"} className="w-full">
            {current ? "Renovar" : `Elegir ${plan.name}`}
          </ChoosePlanButton>
        </WebOnly>
      )}
    </article>
  );
}
