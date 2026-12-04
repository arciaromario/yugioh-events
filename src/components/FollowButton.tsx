"use client";

import { UserCheck, UserPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { setFollow } from "@/app/(app)/jugadores/actions";
import { buttonClass } from "@/components/ui";

/**
 * Seguir o dejar de seguir con un toque (RF-122), con cambio optimista: si falla, vuelve
 * atrás y lo dice. `onChange` avisa al contador de seguidores de arriba.
 */
export function FollowButton({ playerId, alias, following, onChange }: {
  playerId: string; alias: string; following: boolean; onChange?: (on: boolean) => void;
}) {
  const [on, setOn] = useState(following);
  const [error, setError] = useState(false);
  const [, start] = useTransition();

  const toggle = () => {
    const next = !on;
    setOn(next);
    setError(false);
    onChange?.(next);
    start(async () => {
      const r = await setFollow(playerId, alias, next);
      if (r?.error) { setOn(!next); setError(true); onChange?.(!next); }
    });
  };

  return (
    <span className="relative flex shrink-0 flex-col items-end">
      <button type="button" aria-pressed={on} onClick={toggle}
        aria-label={on ? `Dejar de seguir a ${alias}` : `Seguir a ${alias}`}
        className={`${buttonClass(on ? "secondary" : "primary")} min-h-11 px-3 text-sm`}>
        {on ? <UserCheck aria-hidden className="size-4" /> : <UserPlus aria-hidden className="size-4" />}
        {on ? "Siguiendo" : "Seguir"}
      </button>
      <span role="status" className={error ? "text-xs text-danger" : "sr-only"}>{error ? "No se pudo" : ""}</span>
    </span>
  );
}
