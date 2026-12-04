"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Notice } from "@/components/ui";

/**
 * Al aprobar o rechazar, la solicitud sale de la lista y con ella su formulario; el aviso
 * de lo que pasó se muestra aquí, encima de la lista, para que no se pierda.
 */
const Report = createContext<(msg: string) => void>(() => {});
export const useReportResolved = () => useContext(Report);

export function ResolvedNotice({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Report.Provider value={setMsg}>
      {msg && <Notice state={{ ok: msg }} />}
      {children}
    </Report.Provider>
  );
}
