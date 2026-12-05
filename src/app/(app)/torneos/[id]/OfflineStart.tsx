"use client";

import { CloudOff } from "lucide-react";
import { useState, useTransition } from "react";
import { Notice, buttonClass } from "@/components/ui";
import { offlineHref, prepareOffline } from "@/lib/offline/sync";

/**
 * «Gestionar sin conexión» (RF-166): guarda el torneo en el teléfono, lo bloquea para que
 * nadie más lo cambie y abre la pantalla sin conexión. Se explica antes de hacerlo.
 */
export function OfflineStart({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const run = () => start(async () => {
    try {
      await prepareOffline(id);
      window.location.assign(offlineHref(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo preparar el torneo.");
    }
  });

  if (!asking) {
    return (
      <button className={`${buttonClass("secondary")} min-h-11 self-start px-3 text-sm`} onClick={() => { setError(undefined); setAsking(true); }}>
        <CloudOff aria-hidden className="size-4" /> Gestionar sin conexión
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-lg font-bold">¿Gestionar sin conexión?</h2>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-mute">
        <li>El torneo se guarda en este teléfono y podrás emparejar, poner resultados y cerrar el top aunque no haya red.</li>
        <li>Mientras tanto, solo tú lo gestionas: los jugadores no podrán reportar y verán los resultados cuando sincronices.</li>
        <li>Se sincroniza solo al volver la conexión. Al acabar, pulsa «Terminar sin conexión».</li>
      </ul>
      <Notice state={{ error }} />
      <div className="grid grid-cols-2 gap-2">
        <button className={buttonClass("secondary")} disabled={pending} onClick={() => setAsking(false)}>Cancelar</button>
        <button className={buttonClass()} disabled={pending} onClick={run}>
          <CloudOff aria-hidden className="size-4" /> {pending ? "Preparando…" : "Preparar"}
        </button>
      </div>
    </div>
  );
}
