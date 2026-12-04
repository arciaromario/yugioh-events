import { Lock } from "lucide-react";
import { ACHIEVEMENT_ICONS, type Achievement, type Tier } from "@/lib/achievements";
import { formatDate } from "@/lib/datetime";

const TIER: Record<Tier, { label: string; ring: string; text: string }> = {
  bronce: { label: "Bronce", ring: "border-bronze bg-bronze/10 text-bronze", text: "text-bronze" },
  plata: { label: "Plata", ring: "border-silver bg-silver/10 text-silver", text: "text-silver" },
  oro: { label: "Oro", ring: "border-gold bg-gold/12 text-gold", text: "text-gold" },
};

/** Medalla redonda: el metal en el aro y el icono; gris con candado si está bloqueada. */
export function Medal({ a, size = "md" }: { a: Pick<Achievement, "icon" | "tier" | "earned_at">; size?: "sm" | "md" }) {
  const Icon = ACHIEVEMENT_ICONS[a.icon] ?? Lock;
  const box = size === "sm" ? "size-9 border-2" : "size-14 border-[3px]";
  const icon = size === "sm" ? "size-4" : "size-6";
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full ${box} ${a.earned_at ? TIER[a.tier].ring : "border-line bg-card text-mute"}`}>
      <Icon className={icon} />
    </span>
  );
}

/**
 * Insignias del perfil (RF-96): primero las ganadas, luego las que faltan en gris.
 * El metal siempre va escrito, no solo en el color.
 */
export function Achievements({ list, isOwn }: { list: Achievement[]; isOwn: boolean }) {
  const earned = list.filter((a) => a.earned_at).sort((a, b) => b.earned_at!.localeCompare(a.earned_at!));
  const locked = list.filter((a) => !a.earned_at);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mute tabular-nums">{earned.length} de {list.length} insignias</p>
      {earned.length > 0 ? (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {earned.map((a) => (
            <li key={a.key} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
              <Medal a={a} />
              <span className="min-w-0">
                <span className="block font-semibold">{a.name}</span>
                <span className="block text-sm text-mute">{a.description}</span>
                <span className="block text-xs text-mute">
                  <span className={`font-semibold ${TIER[a.tier].text}`}>{TIER[a.tier].label}</span> · {formatDate(a.earned_at!)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mute">{isOwn ? "Aún no tienes insignias. Gana tu primera partida para estrenarte." : "Aún no tiene insignias."}</p>
      )}
      {locked.length > 0 && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">
            Ver las {locked.length} que {isOwn ? "te faltan" : "le faltan"}
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {locked.map((a) => (
              <li key={a.key} className="flex items-center gap-3 rounded-xl border border-dashed border-line p-2.5">
                <Medal a={a} size="sm" />
                <span className="min-w-0 text-sm">
                  <span className="block font-semibold">{a.name} <span className="font-normal text-mute">· {TIER[a.tier].label}</span></span>
                  <span className="block text-mute">{a.goal}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
