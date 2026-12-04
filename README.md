# Yugioh Events

Web mobile first (PWA) para organizar torneos de Yu-Gi-Oh! entre amigos: reserva de puestos, rondas suizas con top cut, resultados que confirman los propios jugadores, ranking Elo e historial.

En iPhone se instala desde Safari con **Compartir → Añadir a pantalla de inicio** y se abre a pantalla completa, como una app. En Android, Chrome ofrece **Instalar aplicación**.

## Stack

- **Next.js 15** (App Router, Server Actions) + **Tailwind 4**
- **Supabase**: Postgres, Auth, Realtime y RLS
- **Vitest** para la lógica del dominio
- Deploy en **Vercel**

## Estructura

```
src/
  app/
    (app)/              Páginas con navegación inferior
      torneos/          Lista con pestañas + detalle con reserva de puesto
      ranking/          Ranking por Elo
      mi-partida/       Emparejamiento actual, reportar y confirmar resultados
      perfil/           Elo, historial y edición del perfil
      admin/            Crear torneos (solo admin)
    login/              Inicio de sesión y registro
    actions.ts          Server Actions (llaman a las RPC de Supabase)
    manifest.ts         Manifest de la PWA
  components/           Navegación inferior y UI base
  lib/
    domain/             Lógica pura, con tests
      elo.ts            Cálculo de Elo (K=40 provisional, K=32 después)
      format.ts         Rondas suizas y tamaño del top según inscritos
      standings.ts      Clasificación con desempates OMW% / GW% / cara a cara
      swiss.ts          Emparejamientos sin revanchas y byes
      topcut.ts         Bracket del top por posición (1-8, 4-5, 2-7, 3-6)
    supabase/           Clientes para navegador, servidor y middleware
supabase/migrations/    Esquema, RLS y funciones RPC
```

## Reglas que se validan en el servidor (Supabase)

| Función | Qué garantiza |
|---|---|
| `reserve_spot` | Bloquea el torneo mientras reserva: dos personas nunca se quedan con el último puesto. Si está lleno, el jugador entra en lista de espera. |
| `release_spot` | Libera el puesto y hace entrar al primero de la lista de espera. |
| `report_result` | Solo pueden reportar los dos jugadores de la partida, con un resultado válido para Bo1/Bo3. En el top no se admiten empates. |
| `confirm_result` | Solo confirma el rival de quien reportó (o un admin). Al confirmar se actualiza el Elo de los dos. |
| `dispute_result` | El rival marca el resultado como disputado y lo resuelve el admin. |

Un jugador no puede cambiarse el rol ni el Elo: un trigger protege esos campos.

## Puesta en marcha

1. Crea un proyecto en [supabase.com](https://supabase.com) (plan gratuito).
2. En **SQL Editor**, ejecuta `supabase/migrations/20261201000000_init.sql`.
3. Copia las variables:
   ```bash
   cp .env.example .env.local
   ```
   Rellénalas desde **Project Settings → API**.
4. Instala y arranca:
   ```bash
   npm install
   npm run dev
   ```
5. Regístrate en la app y hazte admin desde el SQL Editor:
   ```sql
   update profiles set role = 'admin' where alias = 'TU_ALIAS';
   ```

## App Android (APK)

En iPhone se usa la PWA. En Android también hay un APK que se instala como una app normal: es una **Trusted Web Activity** (TWA) que abre https://yugioh-events.vercel.app en Chrome a pantalla completa, sin barra de dirección. Se eligió TWA y no Capacitor porque Google bloquea el inicio de sesión con Google dentro de un WebView; en una TWA funcionan igual que en la PWA el login con Google, la sesión y las notificaciones. Las novedades de la web llegan solas, sin reinstalar.

- **Descarga:** https://yugioh-events.vercel.app/android (no pide sesión). En el móvil hay que permitir «Instalar apps desconocidas» para el navegador la primera vez.
- **Proyecto:** `android/` (paquete `com.yugiohevents.app`). La URL, el nombre y los colores están en `android/app/build.gradle`.
- **Compilación:** el workflow `.github/workflows/android.yml` (Actions → «App Android» → Run workflow, y solo cuando cambia `android/`). Firma el APK, comprueba que la firma coincide con `public/.well-known/assetlinks.json` y lo sube al bucket público `apps` de Supabase (`yugioh-events.apk` y `version.json`). El número de versión es el de la ejecución, así cada APK se instala encima del anterior.
- **Secretos de GitHub:** `ANDROID_KEYSTORE_BASE64` (la clave de firma en base64), `ANDROID_KEYSTORE_PASSWORD`, y los `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` que ya usa la sincronización de cartas.
- **La clave de firma no está en el repo.** Guárdala en un lugar seguro: si se pierde, no se puede publicar una actualización y cada jugador tendría que desinstalar y volver a instalar. Si se cambia, hay que actualizar la huella SHA-256 de `assetlinks.json`.
- **Actualizaciones:** la web llega sola; el APK solo cambia cuando se toca `android/`. El APK abre la web con `?apk=<versionCode>` y, si `version.json` del bucket tiene una versión más nueva, la app muestra «Nueva versión · Actualizar» (`src/components/AndroidUpdateBanner.tsx`), que descarga el APK para instalarlo encima.
- **Iconos:** se generaron desde `public/icons/icon.svg` y `public/brand/mark.svg` (icono adaptable con el símbolo en la zona segura y pantalla de arranque con el color del icono).

## Notificaciones push

Cada fila nueva de `notifications` (la campana de Avisos) se envía también como notificación push: el trigger `notifications_push` llama con `pg_net` a `/api/push`, que la firma con VAPID (`web-push`) y la entrega; `public/sw.js` la muestra. Funciona en la web, en la app Android y en iPhone con la app en la pantalla de inicio (iOS 16.4+). La app instalada lo pregunta la primera vez que se abre; después se cambian en Perfil → Opciones. El catálogo de tipos está en `docs/notificaciones.html`.

- **Vercel:** `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (por ejemplo `mailto:` del admin o la URL de la app) y `PUSH_WEBHOOK_SECRET`. La clave pública está en `src/lib/push.ts`.
- **Supabase Vault** (SQL Editor):
  ```sql
  select vault.create_secret('https://yugioh-events.vercel.app/api/push', 'push_webhook_url');
  select vault.create_secret('<el mismo valor que PUSH_WEBHOOK_SECRET>', 'push_webhook_secret');
  ```
  Sin ellos los avisos se crean igual, pero sin push.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests del dominio (Elo, suizo, top cut y desempates) |
| `npm run e2e` | Pruebas de punta a punta (Playwright) contra Supabase local: login, reservar, reportar y confirmar, y duelos. Borran lo que crean |
| `npm run lint` / `npm run typecheck` | Revisión del código |
| `npm run build` | Build de producción |

## Estado del MVP

- [x] Esquema, RLS y RPC (reservas, resultados y Elo)
- [x] Lógica de dominio con tests
- [x] Auth, perfil, lista y detalle de torneos, reserva de puesto
- [x] Reportar, confirmar y disputar resultados
- [x] Ranking Elo
- [x] Perfil completo: avatar, gráfica de Elo, récord, torneos; lista de jugadores con buscador
- [x] Crear y publicar torneos (admin)
- [ ] Admin: cerrar inscripciones, iniciar el torneo, generar rondas suizas y el top
- [ ] Clasificación en vivo y bracket en el detalle del torneo
- [ ] Historial de torneos y cara a cara
- [ ] Panel de admin: disputas, usuarios, ajustes y temporadas
- [ ] Tiempo real en la pantalla "Mi partida"
