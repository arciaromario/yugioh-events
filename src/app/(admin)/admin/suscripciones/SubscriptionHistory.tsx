import { ActionButton } from "@/components/ActionButton";
import { formatDate } from "@/lib/datetime";
import { cancelSubscription } from "./actions";

export interface SubscriptionRow {
  id: string;
  plan_key: string;
  starts_at: string;
  ends_at: string;
  amount: number | null;
  note: string | null;
  cancelled_at: string | null;
  created_at: string;
}

const money = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });

/** Historial de suscripciones de un jugador (RF-146), con cancelar las que siguen vigentes. */
export function SubscriptionHistory({ rows, planNames }: { rows: SubscriptionRow[]; planNames: Map<string, string> }) {
  const now = Date.now();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {rows.map((s) => {
        const state = s.cancelled_at ? "Cancelada" : Date.parse(s.ends_at) < now ? "Vencida" : Date.parse(s.starts_at) > now ? "Programada" : "En vigor";
        return (
          <li key={s.id} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold">{planNames.get(s.plan_key) ?? s.plan_key}</span>
              <span className={`text-xs font-semibold ${state === "En vigor" ? "text-ok" : "text-mute"}`}>{state}</span>
            </div>
            <p className="text-sm text-mute">
              {formatDate(s.starts_at)} – {formatDate(s.ends_at)}
              {s.amount !== null && ` · ${money.format(s.amount)}`}
              {s.note && ` · ${s.note}`}
            </p>
            {state === "En vigor" || state === "Programada" ? (
              <div className="self-start">
                <ActionButton small icon="cancel" label="Cancelar" variant="secondary" pendingLabel="Cancelando…"
                  confirm={{ text: "Pierde las ventajas de este periodo desde ahora. No se borra nada de lo que creó.", cta: "Cancelar suscripción" }}
                  action={cancelSubscription.bind(null, s.id)} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
