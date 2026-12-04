"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Panel modal que sube desde abajo en el móvil y se centra en pantallas grandes. Usa
 * <dialog>: atrapa el foco, se cierra con Escape y devuelve el foco al botón que lo abrió.
 */
export function Sheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const isOpen = useRef(open);

  useEffect(() => {
    isOpen.current = open;
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // El evento «close» salta también al cerrarlo desde aquí (p. ej. al pasar de un panel a
  // otro): solo se avisa cuando lo cierra el usuario (Escape, fuera o la X).
  const userClose = () => { if (isOpen.current) onClose(); };

  return (
    <dialog
      ref={ref}
      onClose={userClose}
      onClick={(e) => e.target === ref.current && onClose()} // toque fuera del panel
      aria-label={title}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl border border-line bg-bg p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="flex max-h-[80dvh] flex-col" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <header className="flex items-center justify-between gap-2 border-b border-line py-1 pr-1 pl-4">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar"
            className="flex size-11 items-center justify-center rounded-full hover:bg-card">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </dialog>
  );
}
