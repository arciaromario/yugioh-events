"use client";

import { RotateCw, WifiOff } from "lucide-react";
import { useEffect } from "react";
import { buttonClass } from "@/components/ui";

/** Si falla la carga de una pantalla (Supabase caído, sin conexión), ofrece reintentar. */
export default function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-card p-5">
      <WifiOff aria-hidden className="size-6 text-danger" />
      <h1 className="font-display text-2xl font-bold tracking-tight">No pudimos cargar esta pantalla</h1>
      <p className="text-mute">Puede ser la conexión o que el servidor no responde. Tus datos no se han perdido.</p>
      <button onClick={reset} className={buttonClass()}>
        <RotateCw aria-hidden className="size-4" /> Reintentar
      </button>
    </div>
  );
}
