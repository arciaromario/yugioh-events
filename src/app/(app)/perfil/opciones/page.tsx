import { cookies } from "next/headers";
import { PushPreferences } from "@/components/PushPreferences";
import { PushToggle } from "@/components/PushToggle";
import { ThemePicker } from "@/components/ThemePicker";
import { getSessionProfile } from "@/lib/supabase/server";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";

/**
 * Opciones de la app (Perfil → Opciones): tema y notificaciones. Aquí irán también
 * el idioma y otras preferencias.
 */
export default async function OpcionesPage() {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const { profile } = await getSessionProfile();
  const muted: string[] = (profile as { push_muted?: string[] } | null)?.push_muted ?? [];

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">Opciones</h1>
      <section aria-labelledby="sec-tema" className="flex flex-col gap-4">
        <h2 id="sec-tema" className="font-display text-xl font-bold tracking-tight">Tema</h2>
        <ThemePicker initial={theme} />
      </section>
      <section aria-labelledby="sec-notificaciones" className="flex flex-col gap-4">
        <div>
          <h2 id="sec-notificaciones" className="font-display text-xl font-bold tracking-tight">Notificaciones</h2>
          <p className="text-sm text-mute">Avisos en el móvil o en el navegador, aunque no tengas la app abierta. En la campana de Avisos los ves siempre.</p>
        </div>
        <PushToggle />
        {profile && <PushPreferences initialMuted={muted} />}
      </section>
    </div>
  );
}
