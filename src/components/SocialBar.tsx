"use client";

import { Ban, UserCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { loadFollowList, setBlock, setFollow } from "@/app/(app)/jugadores/actions";
import { ActionButton } from "@/components/ActionButton";
import { PeopleSheet } from "@/components/PeopleSheet";
import { Notice, buttonClass } from "@/components/ui";
import type { SocialState } from "@/lib/social";

/** Contador tocable con objetivo de 44 px. */
const COUNTER = "inline-flex min-h-11 items-center gap-1 rounded-lg px-2 hover:bg-card";

/**
 * Publicaciones, seguidores y seguidos (RF-121): las publicaciones llevan a su pestaña y
 * los otros dos abren la lista con buscador. En el perfil de otro, «Seguir» (RF-97) y
 * bloquear (RF-98); bloquear queda en «Más opciones» para que no se pulse sin querer.
 */
export function SocialBar({ playerId, alias, social, isOwn, postsHref }: {
  playerId: string; alias: string; social: SocialState; isOwn: boolean;
  /** Pestaña de publicaciones; null en el perfil de un admin, que no publica. */
  postsHref: string | null;
}) {
  const [follow, setF] = useState({ on: social.iFollow, n: social.followers });
  const [following, setFollowing] = useState(social.following);
  const [list, setList] = useState<"followers" | "following" | null>(null);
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ul className="-ml-2 flex items-center text-sm tabular-nums">
          {postsHref && (
            <li>
              <Link href={postsHref} className={COUNTER}>
                <span className="font-semibold">{social.posts}</span> <span className="text-mute">{social.posts === 1 ? "publicación" : "publicaciones"}</span>
              </Link>
            </li>
          )}
          <li>
            <button type="button" aria-haspopup="dialog" onClick={() => setList("followers")} className={COUNTER}>
              <span className="font-semibold">{follow.n}</span> <span className="text-mute">{follow.n === 1 ? "seguidor" : "seguidores"}</span>
            </button>
          </li>
          <li>
            <button type="button" aria-haspopup="dialog" onClick={() => setList("following")} className={COUNTER}>
              <span className="font-semibold">{following}</span> <span className="text-mute">siguiendo</span>
            </button>
          </li>
        </ul>
        {!isOwn && !social.iBlocked && (
          <button type="button" aria-pressed={follow.on} onClick={toggle}
            className={`${buttonClass(follow.on ? "secondary" : "primary")} min-h-11 px-3 text-sm`}>
            {follow.on ? <UserCheck aria-hidden className="size-4" /> : <UserPlus aria-hidden className="size-4" />}
            {follow.on ? "Siguiendo" : "Seguir"}
          </button>
        )}
      </div>
      <PeopleSheet
        open={list !== null}
        onClose={() => setList(null)}
        title={list === "following" ? (isOwn ? "Siguiendo" : `${alias} sigue a`) : (isOwn ? "Tus seguidores" : `Seguidores de ${alias}`)}
        empty={list === "following" ? (isOwn ? "Aún no sigues a nadie." : `${alias} aún no sigue a nadie.`) : (isOwn ? "Aún no te sigue nadie." : `Aún nadie sigue a ${alias}.`)}
        load={() => loadFollowList(playerId, list ?? "followers")}
        // En tu perfil, seguir o dejar de seguir desde las listas cambia tu «siguiendo».
        onFollowChange={isOwn ? (on) => setFollowing((n) => n + (on ? 1 : -1)) : undefined}
      />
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
