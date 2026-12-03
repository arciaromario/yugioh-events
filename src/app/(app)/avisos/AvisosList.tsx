"use client";

import { AlertTriangle, Ban, Check, Swords, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { markNotificationsRead } from "@/app/actions";

export interface Notification {
  id: number;
  kind: string;
  tournament_id: string | null;
  /** Enlace propio del aviso (p. ej. /duelos/<id>); si no hay, el del torneo. */
  link: string | null;
  title: string;
  body: string | null;
  created_at: string;
  read_at: string | null;
  /** Fecha ya formateada en el servidor (zona de la app). */
  when: string;
}

/** Icono y tono de cada tipo de aviso. */
function look(kind: string): { icon: LucideIcon; tone: string } {
  if (kind === "tournament_cancelled" || kind === "duel_cancelled" || kind === "challenge_cancelled") {
    return { icon: Ban, tone: "bg-danger/10 text-danger" };
  }
  if (kind === "duel_disputed") return { icon: AlertTriangle, tone: "bg-danger/10 text-danger" };
  if (kind === "challenge_declined" || kind === "challenge_expired") return { icon: X, tone: "bg-card text-mute" };
  if (kind === "duel_confirmed" || kind === "duel_resolved") return { icon: Check, tone: "bg-ok/12 text-ok" };
  return { icon: Swords, tone: "bg-brand-solid/10 text-brand" };
}

/**
 * Lista de avisos. Recuerda cuáles estaban sin leer al entrar, para que sigan
 * marcados como «Nuevo» durante esta visita, y los marca como leídos en la base
 * de datos (lo que actualiza el contador de la campana).
 */
export function AvisosList({ items }: { items: Notification[] }) {
  const router = useRouter();
  const [fresh] = useState(() => new Set(items.filter((n) => !n.read_at).map((n) => n.id)));

  useEffect(() => {
    if (fresh.size > 0) markNotificationsRead().then(() => router.refresh());
  }, [fresh, router]);

  return (
    <ol className="divide-y divide-line rounded-xl border border-line">
      {items.map((n) => {
        const isNew = fresh.has(n.id);
        const { icon: Icon, tone } = look(n.kind);
        const href = n.link ?? (n.tournament_id ? `/torneos/${n.tournament_id}` : null);
        const content = (
          <>
            <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}>
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="font-semibold">{n.title}</span>
                {isNew && <span className="rounded-full bg-brand/12 px-2 py-0.5 text-xs font-semibold text-brand">Nuevo</span>}
              </span>
              {n.body && <span className="mt-0.5 block text-sm">{n.body}</span>}
              <span className="mt-1 block text-xs text-mute">{n.when}</span>
            </span>
          </>
        );
        return (
          <li key={n.id} className={isNew ? "bg-brand/6" : ""}>
            {href ? (
              <Link href={href} className="flex min-h-16 items-start gap-3 px-4 py-3 hover:bg-card">{content}</Link>
            ) : (
              <div className="flex min-h-16 items-start gap-3 px-4 py-3">{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
