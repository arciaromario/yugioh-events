import { BadgeCheck } from "lucide-react";
import type { PlanColor } from "@/lib/plans";

const COLOR: Record<PlanColor, string> = { brand: "text-brand", gold: "text-gold" };

/** Verificación junto al alias de quien tiene un plan de pago (RF-152). El color es el del plan. */
export function PlanBadge({ badge, size = "sm" }: { badge?: { name: string; color: PlanColor } | null; size?: "sm" | "lg" }) {
  if (!badge) return null;
  return (
    <span title={badge.name} className={`inline-flex shrink-0 items-center align-middle ${COLOR[badge.color]}`}>
      <BadgeCheck aria-hidden className={size === "lg" ? "size-6" : "size-4"} />
      <span className="sr-only">Plan {badge.name}</span>
    </span>
  );
}
