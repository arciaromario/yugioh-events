import { PushToggle } from "@/components/PushToggle";

/**
 * Opciones de la app (Perfil → Opciones). De momento, las notificaciones; aquí irán
 * también el tema, el idioma y otras preferencias.
 */
export default function OpcionesPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Opciones</h1>
      <section aria-labelledby="sec-notificaciones" className="flex flex-col gap-4">
        <div>
          <h2 id="sec-notificaciones" className="font-display text-xl font-bold tracking-tight">Notificaciones</h2>
          <p className="text-sm text-mute">Avisos en el móvil o en el navegador, aunque no tengas la app abierta. En la campana de Avisos los ves siempre.</p>
        </div>
        <PushToggle />
      </section>
    </div>
  );
}
