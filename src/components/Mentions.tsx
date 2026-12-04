import Link from "next/link";
import { Fragment } from "react";

/** Mismo patrón que private.notify_mentions() en Postgres (RF-133). */
const MENTION = /(@[\p{L}\p{N}_.-]{2,24})/u;

/** Texto con cada @alias enlazado al perfil del jugador. */
export function Mentions({ text }: { text: string }) {
  const parts = text.split(MENTION);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Link key={i} href={`/jugadores/${encodeURIComponent(part.slice(1))}`} className="font-semibold text-brand hover:underline">
            {part}
          </Link>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
