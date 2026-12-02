/** Se muestra mientras una pantalla espera a Supabase en el servidor. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden className="h-9 w-1/2 rounded-lg bg-card motion-safe:animate-pulse" />
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="h-20 rounded-xl border border-line bg-card motion-safe:animate-pulse" />
      ))}
    </div>
  );
}
