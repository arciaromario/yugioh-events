import { AlertTriangle, HardDrive } from "lucide-react";

const MB = 1024 * 1024;
const fmt = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

/** «12,4 MB» o «1,2 GB». */
function size(bytes: number) {
  return bytes >= 1024 * MB ? `${fmt.format(bytes / (1024 * MB))} GB` : `${fmt.format(bytes / MB)} MB`;
}

/**
 * Espacio que ocupan las fotos de las publicaciones frente al del plan de Supabase (RF-139).
 * Desde el 80 % se avisa en dorado y desde el 95 % en rojo, siempre con texto e icono.
 */
export function StorageUsage({ bytes, files, limitMb }: { bytes: number; files: number; limitMb: number }) {
  const limit = limitMb * MB;
  const pct = Math.min(100, (bytes / limit) * 100);
  const level = pct >= 95 ? "danger" : pct >= 80 ? "gold" : "ok";
  const bar = { danger: "bg-danger-solid", gold: "bg-gold", ok: "bg-brand" }[level];

  return (
    <section aria-labelledby="sec-espacio" className="flex flex-col gap-3 rounded-xl border border-line bg-card p-4">
      <h2 id="sec-espacio" className="flex items-center gap-2 font-display text-lg font-bold">
        <HardDrive aria-hidden className="size-5 text-brand" /> Espacio de las fotos
      </h2>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span><span className="text-2xl font-bold tabular-nums">{size(bytes)}</span> <span className="text-mute">de {size(limit)}</span></span>
        <span className="tabular-nums text-mute">{fmt.format(pct)} % · {files === 1 ? "1 archivo" : `${new Intl.NumberFormat("es").format(files)} archivos`}</span>
      </p>
      <div role="meter" aria-label="Espacio usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
        aria-valuetext={`${size(bytes)} de ${size(limit)}`} className="h-2 overflow-hidden rounded-full bg-line/60">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct, bytes > 0 ? 1 : 0)}%` }} />
      </div>
      {level !== "ok" && (
        <p className={`flex items-start gap-2 text-sm font-medium ${level === "danger" ? "text-danger" : "text-gold"}`}>
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {level === "danger"
            ? "Casi no queda espacio: las fotos nuevas pueden fallar. Amplía el plan de Supabase o borra publicaciones antiguas."
            : "Queda poco espacio. Revisa el plan de Supabase antes de que se llene."}
        </p>
      )}
      <p className="text-xs text-mute">Fotos y miniaturas del bucket de publicaciones. Las publicaciones borradas liberan su espacio.</p>
    </section>
  );
}
