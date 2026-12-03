import type { LucideIcon } from "lucide-react";
import Link from "next/link";

/**
 * Botón flotante para la acción principal de la pantalla (p. ej. «Nuevo torneo»).
 * Va sobre la barra inferior, a la derecha, con texto visible.
 * El layout deja sitio abajo para que no tape el último elemento.
 */
export function Fab({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <FabSlot>
      <Link href={href} className={FAB_CLASS}>
        <Icon aria-hidden className="size-5" /> {label}
      </Link>
    </FabSlot>
  );
}

/** Igual que Fab, pero ejecuta algo en la pantalla (p. ej. abrir un panel) en vez de navegar. */
export function FabButton({ label, icon: Icon, onClick, haspopup }: {
  label: string; icon: LucideIcon; onClick: () => void; haspopup?: "dialog";
}) {
  return (
    <FabSlot>
      <button type="button" onClick={onClick} aria-haspopup={haspopup} className={FAB_CLASS}>
        <Icon aria-hidden className="size-5" /> {label}
      </button>
    </FabSlot>
  );
}

const FAB_CLASS =
  "pointer-events-auto inline-flex min-h-14 items-center gap-2 rounded-2xl bg-brand-solid pr-5 pl-4 font-semibold text-on-brand shadow-[0_6px_20px_-4px_rgb(0_0_0/0.35)] transition-colors hover:bg-brand-solid/90";

function FabSlot({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-10"
      // 2.25rem: por encima del botón Jugar, que sobresale 1.5rem de la barra. Las áreas de gestión, sin barra inferior, cambian la altura y el ancho con variables CSS.
      style={{ bottom: "var(--fab-bottom, calc(3.5rem + env(safe-area-inset-bottom) + 2.25rem))" }}
    >
      <div className="mx-auto flex max-w-[var(--fab-max,36rem)] justify-end px-4">{children}</div>
    </div>
  );
}
