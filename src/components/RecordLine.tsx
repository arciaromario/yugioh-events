import { Swords } from "lucide-react";
import { recordLabel, type WLD } from "@/lib/social";

/**
 * Récord de un deck o de una receta (RF-95): victorias, derrotas y % de victorias en
 * duelos y torneos confirmados. Sin partidas, explica cómo se llena.
 */
export function RecordLine({ record, empty, extra }: { record: WLD | null; empty: string; extra?: string }) {
  const total = record ? record.wins + record.losses + record.draws : 0;
  return (
    <p className="flex items-start gap-2 rounded-xl border border-line bg-card px-3 py-2 text-sm">
      <Swords aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
      {record && total > 0 ? (
        <span>
          <span className="font-semibold tabular-nums">{recordLabel(record)}</span>
          <span className="text-mute tabular-nums"> · {Math.round((record.wins / total) * 100)} % de victorias</span>
          {extra && <span className="text-mute"> · {extra}</span>}
        </span>
      ) : (
        <span className="text-mute">{empty}</span>
      )}
    </p>
  );
}
