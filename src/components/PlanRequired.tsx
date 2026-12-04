import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { Empty, buttonClass } from "@/components/ui";

/** Pantalla en lugar de un formulario cuando tu plan no incluye esa ventaja (RF-150). */
export function PlanRequired({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Empty icon={BadgeCheck} title={title}
      action={<Link href="/perfil/plan" className={buttonClass("primary")}>Ver los planes</Link>}>
      {children}
    </Empty>
  );
}
