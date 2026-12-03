"use client";

import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { toYdk, type Zone } from "@/lib/domain/decks";

/** Copiar o descargar un deck en formato .ydk (RF-56, RF-89). */
export function YdkExport({ name, entries }: { name: string; entries: { card_id: number; zone: Zone; quantity: number }[] }) {
  const [copied, setCopied] = useState(false);
  const ydk = toYdk(entries);
  const file = `${name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "deck"}.ydk`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(ydk); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopied(false); }
  };

  return (
    <>
      <p className="text-sm text-mute">El formato de YGOPRODeck, EDOPro y Master Duel.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} disabled={entries.length === 0} className={buttonClass("secondary")}>
          {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />} {copied ? "Copiado" : "Copiar"}
        </button>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(ydk)}`}
          download={file}
          aria-disabled={entries.length === 0}
          className={`${buttonClass("secondary")} ${entries.length === 0 ? "pointer-events-none opacity-50" : ""}`}
        >
          <Download aria-hidden className="size-4" /> Descargar
        </a>
      </div>
      <span role="status" className="sr-only">{copied ? "Deck copiado" : ""}</span>
    </>
  );
}
