"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { markNotificationsRead } from "@/app/actions";
import { notificationHref, notificationStyle } from "@/lib/notifications";

export interface Notification {
  id: number;
  kind: string;
  tournament_id: string | null;
  title: string;
  body: string | null;
  url: string | null;
  created_at: string;
  read_at: string | null;
  /** Fecha ya formateada en el servidor (zona de la app). */
  when: string;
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
        const { icon: Icon, className } = notificationStyle(n.kind);
        const href = notificationHref(n);
        const content = (
          <>
            <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full ${className}`}>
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
