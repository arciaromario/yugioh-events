import { AlertTriangle, CheckCircle2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Título de la página. La sección ya se ve en la AppBar, así que el h1 queda solo
 * para lectores de pantalla; si hay `action`, se muestra alineada a la derecha.
 */
export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className={action ? "mb-2 flex items-center justify-end gap-3" : ""}>
      <h1 className="sr-only">{title}</h1>
      {action}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-card p-4 ${className}`}>{children}</div>;
}

/**
 * Estado vacío. Con `icon` y `action` pasa a ser una pantalla con propósito: qué falta
 * y qué hacer para llenarla.
 */
export function Empty({ children, icon: Icon, title, action }: {
  children: ReactNode; icon?: LucideIcon; title?: string; action?: ReactNode;
}) {
  if (!Icon && !title && !action) {
    return <p className="rounded-xl border border-dashed border-line p-6 text-center text-mute">{children}</p>;
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      {Icon && (
        <span className="grid size-14 place-items-center rounded-2xl bg-brand-solid/10 text-brand">
          <Icon aria-hidden className="size-7" />
        </span>
      )}
      {title && <h2 className="font-logo text-xl font-bold">{title}</h2>}
      <p className="max-w-xs text-mute">{children}</p>
      {action}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "danger" | "danger-outline";

const BUTTON_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-brand-solid text-on-brand hover:bg-brand-solid/90",
  secondary: "border border-line bg-bg text-brand hover:bg-card",
  danger: "bg-danger-solid text-on-brand hover:bg-danger-solid/90",
  "danger-outline": "border border-line bg-bg text-danger hover:border-danger/50 hover:bg-danger/5",
};

export function buttonClass(variant: ButtonVariant = "primary") {
  return `${BUTTON_BASE} ${BUTTON_VARIANT[variant]}`;
}

/**
 * Campo de texto, número, fecha, select o textarea. El estilo vive en la clase
 * .field de globals.css (borde, foco con anillo, error con aria-invalid o al no ser
 * válido tras tocarlo, deshabilitado y flecha propia en los select).
 */
export const inputClass = "field";

/** Enlace pequeño con objetivo táctil de 44 px. */
export const linkClass = "inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand";

/**
 * Resultado de una acción. Los lectores de pantalla lo anuncian: los errores con
 * role="alert" y los éxitos con role="status".
 */
export function Notice({ state }: { state?: { error?: string; ok?: string } }) {
  if (state?.error) {
    return (
      <p role="alert" className="flex items-start gap-2 text-sm font-medium text-danger">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        {state.error}
      </p>
    );
  }
  if (state?.ok) {
    return (
      <p role="status" className="flex items-start gap-2 text-sm font-medium text-ok">
        <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
        {state.ok}
      </p>
    );
  }
  return <p role="status" className="sr-only" />;
}

/**
 * Título visible de las áreas de gestión, donde la barra superior solo dice el área.
 * Con `children`, una línea de explicación debajo.
 */
export function AreaHeader({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-logo text-3xl font-bold tracking-tight text-balance">{title}</h1>
        {children && <p className="mt-1 max-w-prose text-sm text-mute">{children}</p>}
      </div>
      {action}
    </header>
  );
}
