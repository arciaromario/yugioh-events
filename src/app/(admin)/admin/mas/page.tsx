import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { ADMIN_MORE } from "@/components/nav";
import { AreaHeader } from "@/components/ui";

const HINT: Record<string, string> = {
  "/admin/suscripciones": "Quién tiene plan, quién vence pronto, lo cobrado y los planes con sus ventajas.",
  "/admin/denuncias": "Publicaciones y comentarios que los jugadores han denunciado.",
  "/admin/configuracion": "Elo, formatos, rondas, límites de organizadores, duelos y cartas.",
  "/admin/temporadas": "Crear, cambiar las fechas y borrar temporadas.",
  "/admin/elo": "Recalcular el Elo y ver a quien no le cuadra con su historial.",
  "/admin/bitacora": "Quién cambió qué en la plataforma, y cuándo.",
};

/** «Más» del panel de administración: las secciones que no caben en la barra inferior. */
export default function AdminMasPage() {
  return (
    <div className="max-w-xl">
      <AreaHeader title="Más">Ajustes y herramientas de la plataforma.</AreaHeader>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {ADMIN_MORE.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-card">
              <Icon aria-hidden className="size-5 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block text-sm text-mute">{HINT[href]}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-mute" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
