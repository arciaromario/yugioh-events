"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const TABLES = ["matches", "registrations", "tournaments", "challenges"] as const;
const DEBOUNCE_MS = 500;

/**
 * Tiempo real (RNF-05). Escucha los cambios de partidas, inscripciones, torneos y los
 * avisos del usuario y vuelve a pedir la pantalla actual al servidor (router.refresh):
 * se actualizan los datos sin recargar ni perder lo que haya escrito en un formulario.
 * Agrupa las ráfagas (una ronda nueva inserta muchas partidas) y refresca también al
 * volver a la app desde segundo plano, por si se perdió algún evento.
 */
export function LiveRefresh({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), DEBOUNCE_MS);
    };

    // Realtime aplica la RLS con el token de quien escucha: hay que dárselo antes de
    // unirse al canal, o entraría como anónimo y no recibiría nada.
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    const { data: auth } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) void supabase.realtime.setAuth(session.access_token);
    });
    void supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      if (cancelled) return;
      // Nombre único: en desarrollo React monta el efecto dos veces y el canal anterior aún se está cerrando.
      channel = supabase.channel(`app-${userId}-${crypto.randomUUID()}`);
      for (const table of TABLES) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
      }
      channel.on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, refresh);
      channel.subscribe();
    });

    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      auth.subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [router, userId]);

  return null;
}
