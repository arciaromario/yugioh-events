import type { LucideIcon } from "lucide-react";
import Link from "next/link";

/**
 * Floating action button for the screen's main action (e.g. "Nuevo torneo").
 * It sits above the bottom navigation on the right, with a visible label.
 * The layout leaves bottom room so it doesn't cover the last item.
 */
export function Fab({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-10"
      style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom) + 1rem)" }}
    >
      <div className="mx-auto flex max-w-xl justify-end px-4">
        <Link
          href={href}
          className="pointer-events-auto inline-flex min-h-14 items-center gap-2 rounded-2xl bg-brand-solid pr-5 pl-4 font-semibold text-on-brand shadow-[0_6px_20px_-4px_rgb(0_0_0/0.35)] transition-colors hover:bg-brand-solid/90"
        >
          <Icon aria-hidden className="size-5" /> {label}
        </Link>
      </div>
    </div>
  );
}
