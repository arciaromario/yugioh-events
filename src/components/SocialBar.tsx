"use client";

import { Ban, UserCheck, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { setBlock, setFollow } from "@/app/(app)/jugadores/actions";
import { ActionButton } from "@/components/ActionButton";
import { Notice, buttonClass } from "@/components/ui";
import type { SocialState } from "@/lib/social";

/**
 * Seguidores y seguidos; en el perfil de otro, «Seguir» (RF-97) y bloquear (RF-98).
 * Bloquear queda en «Más opciones» para que no se pulse sin querer.
 */
export function SocialBar({ playerId, alias, social, isOwn }: {
  playerId: string; alias: string; social: SocialState; isOwn: boolean;
}) {
  const [follow, setF] = useState({ on: social.iFollow, n: social.followers });
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  const toggle = () => {
    const before = follow;
    setF({ on: !follow.on, n: follow.n + (follow.on ? -1 : 1) });
    setError(undefined);
    start(async () => {
      const r = await setFollow(playerId, alias, !before.on);
      if (r?.error) { setF(before); setError(r.error); }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="text-sm tabular-nums">
          <span className="font-semibold">{follow.n}</span> <span className="text-mute">{follow.n === 1 ? "seguidor" : "seguidores"}</span>
          {" · "}
          <span className="font-semibold">{social.following}</span> <span className="text-mute">siguiendo</span>
        </p>
        {!isOwn && !social.iBlocked && (
          <button type="button" aria-pressed={follow.on} onClick={toggle}
            className={`${buttonClass(follow.on ? "secondary" : "primary")} min-h-11 px-3 text-sm`}>
            {follow.on ? <UserCheck aria-hidden className="size-4" /> : <UserPlus aria-hidden className="size-4" />}
            {follow.on ? "Siguiendo" : "Seguir"}
          </button>
        )}
      </div>
      {error && <Notice state={{ error }} />}
      {!isOwn && (social.iBlocked ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
          <p className="flex items-center gap-2 text-sm"><Ban aria-hidden className="size-4 text-danger" /> Has bloqueado a {alias}. No puede retarte ni seguirte, y no lo sabe.</p>
          <ActionButton label="Desbloquear" small action={setBlock.bind(null, playerId, alias, false)} />
        </div>
      ) : (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-mute hover:text-ink">Más opciones</summary>
          <div className="mt-1 max-w-sm">
            <ActionButton
              label={`Bloquear a ${alias}`}
              variant="danger-outline"
              small
              action={setBlock.bind(null, playerId, alias, true)}
              confirm={{ text: `${alias} no podrá retarte, aceptar tus retos abiertos ni seguirte. Dejaréis de seguiros. No se le avisa.`, cta: "Bloquear" }}
            />
          </div>
        </details>
      ))}
    </div>
  );
}
