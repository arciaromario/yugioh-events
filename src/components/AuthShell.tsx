import type { ReactNode } from "react";
import { AndroidAppBanner } from "./AndroidAppBanner";
import { Logo } from "./Logo";

/** Marco de las pantallas fuera de la sesión: login, recuperación y contraseña nueva. */
export function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
      <AndroidAppBanner className="mb-8" />
      <div className="mb-8">
        <Logo className="mb-8" />
        <h1 className="font-logo text-4xl font-bold tracking-tight">{title}</h1>
        {intro && <p className="mt-2 text-mute">{intro}</p>}
      </div>
      {children}
    </main>
  );
}
