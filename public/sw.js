// Service worker de Yugioh Events: notificaciones push y la pantalla sin conexión.
// Las notificaciones las envía /api/push; el contenido es { title, body, url, tag }.

// Gestión de torneos sin conexión (RF-166): se guarda la pantalla /sin-conexion con sus
// archivos. Con red, todo va a la red como siempre; solo si falla se usa lo guardado, y
// cualquier página que no cargue lleva a /sin-conexion.
const OFFLINE_CACHE = "yge-sin-conexion-v1";
const OFFLINE_PAGE = "/sin-conexion";

async function precacheOffline() {
  const res = await fetch(OFFLINE_PAGE, { cache: "no-store", credentials: "same-origin", redirect: "manual" });
  // Sin sesión el middleware redirige a /login: no hay nada que guardar.
  if (!res.ok || res.type === "opaqueredirect") return;
  const html = await res.clone().text();
  const assets = new Set();
  for (const m of html.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s)?#]+/g)) {
    assets.add(m[0].startsWith("/") ? m[0] : `/_next/${m[0]}`);
  }
  for (const icon of ["/icons/icon.svg", "/icons/icon-192.png", "/manifest.webmanifest"]) assets.add(icon);
  const cache = await caches.open(OFFLINE_CACHE);
  await Promise.all([...assets].map(async (url) => {
    try {
      const r = await fetch(url, { credentials: "same-origin" });
      if (r.ok) await cache.put(url, r);
    } catch {
      // Un archivo que falta no impide guardar el resto.
    }
  }));
  await cache.put(OFFLINE_PAGE, res);
  // Fuera lo de versiones anteriores de la app.
  for (const key of await cache.keys()) {
    const path = new URL(key.url).pathname;
    if (path !== OFFLINE_PAGE && !assets.has(path)) await cache.delete(key);
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(precacheOffline().catch(() => {}));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("message", (event) => {
  if (event.data?.type === "precache-offline") event.waitUntil(precacheOffline().catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith((async () => {
    try {
      return await fetch(req);
    } catch (err) {
      const cache = await caches.open(OFFLINE_CACHE);
      if (req.mode === "navigate") {
        const page = await cache.match(OFFLINE_PAGE);
        if (page) {
          if (url.pathname === OFFLINE_PAGE) return page;
          // Desde la página de un torneo, a ese torneo en la pantalla sin conexión.
          const id = url.pathname.match(/^\/(?:admin\/)?torneos\/([^/]+)\/?$/)?.[1];
          return Response.redirect(`${OFFLINE_PAGE}${id ? `?t=${id}` : ""}`, 302);
        }
        throw err;
      }
      const hit = await cache.match(req, { ignoreSearch: url.pathname.startsWith("/_next/") });
      if (hit) return hit;
      throw err;
    }
  })());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Yugioh Events", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag,
      data: { url: data.url || "/avisos" },
    }),
  );
});

// Al tocar la notificación se abre su enlace, reutilizando una pestaña de la app si la hay.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/avisos", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
