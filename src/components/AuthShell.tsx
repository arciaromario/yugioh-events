import type { ReactNode } from "react";

/** Marco de las pantallas fuera de la sesión: login, recuperación y contraseña nueva. */
export function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <div className="mb-8">
        <div className="mb-8 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={40} height={40} className="rounded-lg" />
          <span className="font-display text-lg font-bold">YGO Events</span>
        </div>
        <h1 className="font-display text-4xl font-bold tracking-tight">{title}</h1>
        {intro && <p className="mt-2 text-mute">{intro}</p>}
      </div>
      {children}
    </main>
  );
}
