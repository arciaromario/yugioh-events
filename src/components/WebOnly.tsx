"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Solo en la web, nunca dentro de la app Android (RF-159): Google Play no deja pedir pagos
 * fuera de su sistema dentro de la app. La app abre la web con `?apk=` o con su referrer y
 * AndroidUpdateBanner lo recuerda en localStorage. Hasta saberlo no se muestra nada.
 */
export function WebOnly({ children }: { children: ReactNode }) {
  const [web, setWeb] = useState(false);
  useEffect(() => {
    let android = document.referrer.startsWith("android-app://com.yugiohevents.app")
      || new URLSearchParams(location.search).has("apk");
    try {
      android ||= localStorage.getItem("yge:apk-version") !== null;
    } catch {
      // Sin almacenamiento: nos quedamos con el referrer.
    }
    setWeb(!android);
  }, []);
  return web ? <>{children}</> : null;
}
