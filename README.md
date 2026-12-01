# Yu-Gi-Oh Events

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

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests del dominio (Elo, suizo, top cut y desempates) |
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
