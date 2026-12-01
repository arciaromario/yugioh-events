import type { ReactNode } from "react";

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="mb-4 flex items-center justify-between gap-3">
      <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
      {action}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-card p-4 ${className}`}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line p-6 text-center text-mute">{children}</p>;
}

export const buttonClass =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 font-semibold text-white disabled:opacity-50";

export const inputClass =
  "min-h-11 w-full rounded-lg border border-line bg-bg px-3 text-base outline-none focus:border-brand";
