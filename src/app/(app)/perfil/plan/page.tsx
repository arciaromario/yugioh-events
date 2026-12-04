import { CalendarClock, CircleX, Hourglass, Wallet } from "lucide-react";
import { ActionButton } from "@/components/ActionButton";
import { PlanBadge } from "@/components/PlanBadge";
import { WebOnly } from "@/components/WebOnly";
import { formatDate } from "@/lib/datetime";
import { formatFeature, loadMyPlan, loadMyRequest, loadPlans, monthsLabel, type Plan } from "@/lib/plans";
import { getSessionProfile } from "@/lib/supabase/server";
import { cancelPlanRequest } from "./actions";
import { RequestPlanForm } from "./RequestPlanForm";

const DAY = 86_400_000;

/**
 * Plan (RF-149, RF-161): el plan vigente, cuándo vence, qué incluye cada plan, pedir uno
 * y cómo pagar. Pedir y pagar solo en la web: Google Play no deja cobrar por fuera (RF-159).
 */
export default async function MiPlanPage() {
  const { supabase, user } = await getSessionProfile();
  const [{ plans, features }, { data: settings }, request] = await Promise.all([
    loadPlans(supabase),
    supabase.from("app_settings").select("payment_instructions, subscription_grace_days").eq("id", 1).single(),
    loadMyRequest(supabase, user!.id),
  ]);
  const mine = await loadMyPlan(supabase, plans);
  const visible = plans.filter((p) => p.is_active || p.key === mine.plan.key);
  const now = Date.now();
  const days = mine.ends_at ? Math.max(0, Math.ceil((Date.parse(mine.ends_at) - now) / DAY)) : null;
  const paid = plans.filter((p) => p.key !== "free" && p.is_active);
  const planName = (k: string) => plans.find((p) => p.key === k)?.name ?? k;
  const badge = mine.plan.color ? { name: mine.plan.name, color: mine.plan.color } : null;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Plan</h1>
      <section aria-labelledby="sec-actual" className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-5">
        <p id="sec-actual" className="text-sm text-mute">Tu plan</p>
        <p className="flex items-center gap-2 font-display text-3xl font-bold tracking-tight">
          {mine.plan.name} <PlanBadge badge={badge} size="lg" />
        </p>
        {mine.plan.description && <p className="text-sm">{mine.plan.description}</p>}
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
        {mine.plan.key === "free" && (
          <p className="text-sm text-mute">
            Juegas torneos y duelos, sales en el ranking y ves todas las publicaciones. Si un plan vence, lo que creaste se conserva.
          </p>
        )}
      </section>

      <section aria-labelledby="sec-comparar" className="flex flex-col gap-3">
        <h2 id="sec-comparar" className="font-display text-xl font-bold tracking-tight">Qué incluye cada plan</h2>
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[22rem] border-collapse text-sm">
            <caption className="sr-only">Ventajas de cada plan</caption>
            <thead>
              <tr>
                <th scope="col" className="w-2/5 py-2 pr-2 text-left font-semibold text-mute">Ventaja</th>
                {visible.map((p) => <PlanHead key={p.key} plan={p} current={p.key === mine.plan.key} />)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {features.map((f) => (
                <tr key={f.key}>
                  <th scope="row" className="py-2.5 pr-2 text-left font-normal">
                    {f.name}
                    {f.description && <span className="block text-xs text-mute">{f.description}</span>}
                  </th>
                  {visible.map((p) => {
                    const v = formatFeature(f, p.values[f.key] === undefined ? 0 : p.values[f.key]);
                    return (
                      <td key={p.key} className={`px-1 py-2.5 text-center tabular-nums ${p.key === mine.plan.key ? "bg-brand/10 font-semibold" : ""} ${v === "No" ? "text-mute" : ""}`}>
                        {v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {request?.status === "pending" && (
        <section aria-labelledby="sec-solicitud" role="status" className="flex flex-col gap-2 rounded-2xl border border-brand/40 bg-brand/5 p-5">
          <h2 id="sec-solicitud" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
            <Hourglass aria-hidden className="size-5 text-brand" /> Solicitud pendiente
          </h2>
          <p className="text-sm">
            Pediste el plan {planName(request.plan_key)} por {monthsLabel(request.months)} el {formatDate(request.created_at)}.
            Te avisaremos cuando el administrador la revise.
          </p>
          {request.note && <p className="text-sm text-mute">«{request.note}»</p>}
          <div className="self-start">
            <ActionButton small icon="cancel" label="Retirar solicitud" pendingLabel="Retirando…" action={cancelPlanRequest.bind(null, request.id)} />
          </div>
        </section>
      )}
      {request?.status === "rejected" && request.resolved_at && Date.parse(request.resolved_at) > now - 30 * DAY && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm">
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
          <span>
            No se aprobó tu solicitud del plan {planName(request.plan_key)} ({formatDate(request.resolved_at)}).
            {request.admin_note && ` Motivo: ${request.admin_note}`}
          </span>
        </p>
      )}

      <WebOnly>
        {request?.status !== "pending" && paid.length > 0 && (
          <section aria-labelledby="sec-pedir" className="flex flex-col gap-3 rounded-2xl border border-line p-5">
            <div>
              <h2 id="sec-pedir" className="font-display text-xl font-bold tracking-tight">Pedir un plan</h2>
              <p className="text-sm text-mute">
                {mine.plan.key === "free"
                  ? "Elige plan y duración. El administrador lo activa cuando confirme el pago."
                  : "Renueva tu plan o cámbialo por otro. Si cambias de plan, el nuevo sustituye al actual desde que lo aprueben."}
              </p>
            </div>
            <RequestPlanForm plans={paid} current={mine.plan.key} />
          </section>
        )}
        <section aria-labelledby="sec-pagar" className="flex flex-col gap-2 rounded-2xl border border-line p-5">
          <h2 id="sec-pagar" className="flex items-center gap-2 font-display text-xl font-bold tracking-tight">
            <Wallet aria-hidden className="size-5 text-brand" /> Cómo pagar
          </h2>
          <p className="whitespace-pre-line text-sm">{settings?.payment_instructions}</p>
          <p className="text-xs text-mute">
            Si vence, tienes {settings?.subscription_grace_days ?? 3} días de gracia con las mismas ventajas. Después no se borra nada.
          </p>
        </section>
      </WebOnly>
    </div>
  );
}

function PlanHead({ plan, current }: { plan: Plan; current: boolean }) {
  return (
    <th scope="col" className={`rounded-t-lg px-1 py-2 text-center align-bottom ${current ? "bg-brand/10" : ""}`}>
      <span className="flex flex-col items-center gap-0.5">
        {plan.color && <PlanBadge badge={{ name: plan.name, color: plan.color }} />}
        <span className="font-semibold leading-tight">{plan.name}</span>
        {plan.price_text && <span className="text-xs font-normal text-mute">{plan.price_text}</span>}
        {current && <span className="text-xs font-semibold text-brand">Tu plan</span>}
      </span>
    </th>
  );
}
