# Yugioh Events

PWA mobile first para torneos de Yu-Gi-Oh! entre amigos. Next.js 15 + Supabase.

## Idioma (obligatorio)

**Todo en español**: las respuestas al usuario, los textos de la interfaz, los comentarios del código, los mensajes de commit, la documentación y este archivo. Los nombres de variables, funciones y archivos pueden seguir en inglés, como es habitual en el código.

## Revisión de Sourcery (obligatoria en PRs)

Sourcery revisa los pull requests de este repositorio. Tras abrir o subir un PR, espera a que termine el check `Sourcery review`, lee su resumen y sigue las `<agent_instructions>` que contiene (corregir o responder cada comentario pendiente). Si en 5 minutos no aparece el check, continúa sin él.

## Documento de requisitos (obligatorio)

`docs/requisitos.html` es la fuente del artefacto https://claude.ai/artifact/VJnqr7n13L1XbmrfAX2otp

**Cada vez que implementes, cambies o quites algo, actualiza ese documento y vuelve a publicar el artefacto** (herramienta Artifact, `file_path: docs/requisitos.html`, `url` con el enlace de arriba), en la misma tarea y antes de cerrarla:

- Actualiza el estado de cada requisito afectado en el objeto `S`: `done`, `part` (la lógica o la base de datos están listas pero falta una pantalla o una parte) o `todo`, con una nota breve de qué existe y qué falta.
- Si cambia un requisito, una decisión o un detalle, actualiza también su texto.
- Mantén al día las líneas que dicen qué está probado y qué no.
- Haz commit del documento junto con el cambio de código.

## Catálogo de notificaciones (obligatorio)

`docs/notificaciones.html` es la fuente del artefacto https://claude.ai/artifact/4azuy83HuyUhihyMkaNVnh y lista cada aviso (`notifications.kind`): cuándo se envía, a quién, título, texto y enlace. Cuando añadas, cambies o quites un aviso, o el usuario proponga uno nuevo, actualiza su entrada (`done` o `todo` en el array `N`), vuelve a publicar el artefacto (`file_path: docs/notificaciones.html`, `url` con el enlace de arriba) y sigue los pasos de su sección «Añadir una notificación» (migración nueva, icono en `src/lib/notifications.ts`).

## Catálogo de insignias (obligatorio)

`docs/insignias.html` es la fuente del artefacto https://claude.ai/artifact/6HitCgJbqZsfXGGjSp2WyD y lista cada insignia (`achievements.key`): condición, icono de lucide, metal y cómo se calcula. Cuando añadas, cambies o quites una, o el usuario proponga una nueva, actualiza su entrada (`done` o `todo` en el array `B`), vuelve a publicar el artefacto y sigue los pasos de su sección «Añadir una insignia» (migración nueva con la fila y su condición en `award_achievements()`, icono en `src/lib/achievements.ts`).

## Avisos de versión

Cada despliegue en producción avisa a todos los jugadores (`app_released`, GitHub Action `aviso-version.yml`). En el mensaje de cada commit a `main` añade una línea `Novedades: …` en español, corta y pensada para los jugadores (qué pueden hacer ahora), o `[sin aviso]` si el cambio no les afecta (documentación, refactor, CI).

## Diseño: siempre con Impeccable (obligatorio)

Todo el trabajo de interfaz (pantallas nuevas, componentes, estilos, textos, correcciones) pasa por la skill `impeccable:impeccable`, aunque el usuario no la nombre:

1. Carga la skill y ejecuta `impeccable context` una vez por sesión.
2. Usa el playbook que corresponda (`polish`, `harden`, `adapt`, `layout`…; las pantallas nuevas por new-work) y lee `reference/craft-floor.md` antes de editar interfaz.
3. Usa los tokens y componentes del sistema de diseño: colores de `globals.css` (`--brand`, `--brand-solid`, `--ok`, `--danger`, `--gold`…), `buttonClass(variante)`, `Notice`, `inputClass`, `linkClass`, `ImageDropzone` (cualquier subida de imagen), `keepValues` (formularios con `useActionState`: `onSubmit={keepValues(action)}`, nunca `action={…}`, para que no se vacíen los campos al fallar), `FabAction` y `ActionButton` para acciones, e iconos de lucide. Navegación: el perfil vive en la `AppBar` (avatar a la derecha), la barra inferior tiene solo las secciones principales y la acción principal de cada pantalla va en un `Fab` o `FabAction` (por ejemplo, Nuevo torneo), no en la cabecera. Nada de colores escritos a mano ni emoji como iconos.
4. Antes de cerrar: revisa el render en modo claro y oscuro a 390 px (contraste ≥ 4,5:1, etiquetas, foco visible, objetivos de 44 px) y atiende lo que señale el detector.

El proyecto aún no tiene `PRODUCT.md` ni `DESIGN.md`; la referencia de diseño es el código actual. Propón `/impeccable init` antes de una pantalla grande nueva.

## Comandos

| Comando | Para qué |
|---|---|
| `bun run dev` | App en http://localhost:3000 |
| `bun run db:start` / `db:stop` | Supabase local (Docker) |
| `bun run db:reset` | Reaplica las migraciones y `supabase/seed.sql` (borra los datos locales) |
| `bun run db:status` | URL y claves locales (para `.env.local`) |
| `npm test` | Vitest del dominio (`src/lib/domain`) |
| `npm run e2e` | Pruebas de punta a punta con Playwright (`e2e/`) contra Supabase local; arranca la app sola. Con un Chromium ya instalado: `E2E_CHROMIUM=/ruta/al/chrome` |
| `npm run lint` / `npm run typecheck` | Ejecutar antes de cada commit |

Usuarios del seed: `admin@local.test` (Admin, solo administra: no juega), `kaiba@local.test` (Kaiba, organizador de los torneos del seed), `duke@local.test` (Duke, organizador), `yugi@local.test`, `joey@local.test`… contraseña `duelo1234`.

## Convenciones

- Las reglas críticas (puestos, resultados, Elo, permisos, transiciones del torneo) viven en Postgres: funciones `SECURITY DEFINER` más RLS. La interfaz las llama mediante Server Actions (`src/app/actions.ts` y los `actions.ts` de cada ruta).
- La lógica pura del torneo vive en `src/lib/domain`, con tests.
- Los cambios de esquema van siempre en una migración nueva en `supabase/migrations/`. Nunca edites una ya aplicada.
- Las fechas se guardan en ISO desde el navegador y se muestran con `src/lib/datetime.ts` (zona `NEXT_PUBLIC_TIME_ZONE`).
- Antes de decir que algo funciona, pruébalo contra Supabase local. Si una prueba crea datos, deja los datos del usuario como estaban.
- **El usuario puede estar usando la app mientras pruebas.** Nunca restaures el Elo ni otros datos desde una copia tomada antes de la prueba: borrarías lo que el usuario hizo entretanto. Deshaz solo lo que cambió la prueba (por ejemplo, resta a cada perfil los `delta` de `elo_history` de las partidas de prueba y descuenta esas partidas de `matches_played` antes de borrarlas), y comprueba al final que el Elo de cada perfil coincide con su historial.
