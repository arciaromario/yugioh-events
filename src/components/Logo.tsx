/**
 * Logo de Yugioh Events (diseño en public/brand): dos cartas cruzadas con una estrella.
 * Los colores salen de los tokens --logo-*, así que se adapta al modo claro y oscuro.
 */

/** El símbolo. `small` es la versión simplificada (sin pestañas ni marco interior) para 40 px o menos. */
export function LogoMark({ size = 40, small = size <= 40, className = "" }: { size?: number; small?: boolean; className?: string }) {
  const stroke = small ? 9 : 4;
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden className={`shrink-0 ${className}`}>
      <g transform="rotate(-16 100 100)">
        <rect x="62" y="36" width="76" height="108" rx="9" className="fill-logo-violet stroke-logo-edge" strokeWidth={stroke} />
        {!small && (
          <>
            <rect x="80" y="28" width="7" height="16" rx="3.5" className="fill-logo-edge" />
            <rect x="113" y="28" width="7" height="16" rx="3.5" className="fill-logo-edge" />
          </>
        )}
      </g>
      <g transform="rotate(16 100 100)">
        <rect x="62" y="44" width="76" height="116" rx="9" className="fill-logo-night stroke-logo-edge" strokeWidth={stroke} />
        {!small && <rect x="70" y="52" width="60" height="100" rx="5" fill="none" className="stroke-logo-gold" strokeWidth="1.5" opacity="0.6" />}
        <path
          d={small
            ? "M100 64 L108.5 92 L136 101 L108.5 110 L100 138 L91.5 110 L64 101 L91.5 92 Z"
            : "M100 72 L107.5 93.5 L129 101 L107.5 108.5 L100 130 L92.5 108.5 L71 101 L92.5 93.5 Z"}
          className="fill-logo-gold"
        />
      </g>
    </svg>
  );
}

/** Símbolo y logotipo «YUGIOH EVENTS», para las pantallas de entrada. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} role="img" aria-label="Yugioh Events">
      <LogoMark size={56} />
      <div className="font-logo leading-none" aria-hidden>
        <p className="text-[28px] font-bold tracking-[0.03em]">YUGIOH</p>
        <p className="mt-1 text-[13px] font-semibold tracking-[0.42em] text-gold">EVENTS</p>
      </div>
    </div>
  );
}
