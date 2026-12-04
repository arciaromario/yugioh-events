import { BookOpen, Medal, Swords, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { formatDate } from "@/lib/datetime";
import type { ActivityItem } from "@/lib/social";

const KIND: Record<ActivityItem["kind"], { icon: LucideIcon; tone: string; text: (i: ActivityItem) => string }> = {
  recipe: { icon: BookOpen, tone: "text-brand", text: (i) => `publicó la receta ${i.label}${i.detail ? ` (${i.detail})` : ""}` },
  title: { icon: Trophy, tone: "text-gold", text: (i) => `ganó el torneo ${i.label}` },
  achievement: { icon: Medal, tone: "text-gold", text: (i) => `ganó la insignia ${i.label}` },
  duel: { icon: Swords, tone: "text-ok", text: (i) => `ganó un duelo a ${i.label}${i.detail ? ` (${i.detail})` : ""}` },
};

/** Lo último de los jugadores que sigues (RF-97). */
export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  return (
    <section aria-labelledby="sec-actividad" className="mt-8 flex flex-col gap-2">
      <h2 id="sec-actividad" className="font-display text-lg font-bold">Actividad de los que sigues</h2>
      <ul className="divide-y divide-line border-y border-line">
        {items.map((i) => {
          const k = KIND[i.kind];
          return (
            <li key={`${i.kind}-${i.actor_id}-${i.at}-${i.label}`}>
              <Link href={i.url} className="flex min-h-14 items-center gap-3 py-2">
                <span className="relative shrink-0">
                  <Avatar alias={i.actor_alias} url={i.actor_avatar} size={36} />
                  <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border border-line bg-bg">
                    <k.icon aria-hidden className={`size-3 ${k.tone}`} />
                  </span>
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-semibold">{i.actor_alias}</span> {k.text(i)}
                  <span className="block text-xs text-mute">{formatDate(i.at)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
