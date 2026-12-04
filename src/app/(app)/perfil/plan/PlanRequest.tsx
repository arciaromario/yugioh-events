"use client";

import { Wallet } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Sheet } from "@/components/Sheet";
import { buttonClass } from "@/components/ui";
import { RequestPlanForm } from "./RequestPlanForm";

type PaidPlan = { key: string; name: string; price_text: string | null };

const Open = createContext<(plan: string) => void>(() => {});

/**
 * Pedir un plan en un panel modal (RF-161): lo abren «Elegir» en la tarjeta de cada plan y
 * «Renovar», con ese plan ya marcado. Dentro, los dos pasos: pagar y enviar la solicitud.
 */
export function PlanRequestProvider({ plans, current, instructions, children }: {
  plans: PaidPlan[]; current: string; instructions: string; children: ReactNode;
}) {
  const [open, setOpen] = useState<{ plan: string; n: number } | null>(null);
  const [n, setN] = useState(0);
  const show = (plan: string) => { setN(n + 1); setOpen({ plan, n: n + 1 }); };
  const renewing = open?.plan === current;

  return (
    <Open.Provider value={show}>
      {children}
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={renewing ? "Renovar tu plan" : "Pedir un plan"}>
        <div className="flex flex-col gap-5">
          <div className="flex gap-3 rounded-xl bg-card p-4">
            <Wallet aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold">1. Paga</p>
              <p className="text-sm whitespace-pre-line">{instructions}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">2. Envía la solicitud</p>
            {open && (
              // Se monta de nuevo en cada apertura: plan marcado y formulario limpio.
              <RequestPlanForm key={open.n} plans={plans} current={current} chosen={open.plan} onDone={() => setOpen(null)} />
            )}
          </div>
        </div>
      </Sheet>
    </Open.Provider>
  );
}

/** Botón que abre el panel con un plan marcado. */
export function ChoosePlanButton({ plan, variant = "primary", className = "", children }: {
  plan: string; variant?: "primary" | "secondary"; className?: string; children: ReactNode;
}) {
  const open = useContext(Open);
  return (
    <button type="button" onClick={() => open(plan)} className={`${buttonClass(variant)} ${className}`} aria-haspopup="dialog">
      {children}
    </button>
  );
}
