# Yu-Gi-Oh Events

PWA mobile first for Yu-Gi-Oh! tournaments between friends. Next.js 15 + Supabase. The user works in Spanish: UI text, commits and docs are written in Spanish.

## Requirements document (mandatory)

`docs/requisitos.html` is the source of the artifact https://claude.ai/artifact/VJnqr7n13L1XbmrfAX2otp

**Every time you implement, change or remove something, update that document and republish the artifact** (Artifact tool, `file_path: docs/requisitos.html`, `url` set to the link above), within the same task and before closing it:

- Update each affected requirement's status in the `S` object: `done`, `part` (logic or database ready but a screen or part is missing) or `todo`, with a short note saying what exists and what is missing.
- If a requirement, decision or detail changes, update its text as well.
- Keep accurate the lines that say what is tested and what isn't.
- Commit the document together with the code change.

## Design: always with Impeccable (mandatory)

All UI work (new screens, components, styles, copy, fixes) goes through the `impeccable:impeccable` skill, even if the user doesn't name it:

1. Load the skill and run `impeccable context` once per session.
2. Use the playbook that fits (`polish`, `harden`, `adapt`, `layout`…; new screens via new-work) and read `reference/craft-floor.md` before editing UI.
3. Use the design system's tokens and components: colors from `globals.css` (`--brand`, `--brand-solid`, `--ok`, `--danger`, `--gold`…), `buttonClass(variant)`, `Notice`, `inputClass`, `linkClass`, `ImageDropzone` (any image upload), `keepValues` (forms with `useActionState`: `onSubmit={keepValues(action)}`, never `action={…}`, so fields are not cleared on error), lucide icons. Navigation: the profile lives in the `AppBar` (avatar on the right), the bottom nav has only the main sections, and each screen's main action goes in a `Fab` (e.g. Nuevo torneo), not in the header. No hand-written colors and no emoji as icons.
4. Before closing: check the render in light and dark mode at 390px (contrast ≥ 4.5:1, labels, visible focus, 44px targets) and act on the detector's findings.

The project doesn't have a `PRODUCT.md` or `DESIGN.md` yet; the current code is the design reference. Suggest `/impeccable init` before a new major screen.

## Commands

| Command | Use |
|---|---|
| `bun run dev` | App at http://localhost:3000 |
| `bun run db:start` / `db:stop` | Local Supabase (Docker) |
| `bun run db:reset` | Reapply migrations + `supabase/seed.sql` (wipes local data) |
| `bun run db:status` | Local URL and keys (for `.env.local`) |
| `npm test` | Vitest for the domain (`src/lib/domain`) |
| `npm run lint` / `npm run typecheck` | Run before committing |

Seed users: `admin@local.test` (Kaiba, admin), `yugi@local.test`, `joey@local.test`… password `duelo1234`.

## Conventions

- Critical rules (spots, results, Elo, permissions) live in Postgres: `SECURITY DEFINER` functions plus RLS. The UI calls them through Server Actions in `src/app/actions.ts`.
- Pure tournament logic lives in `src/lib/domain`, with tests.
- Schema changes always go in a new migration under `supabase/migrations/`. Never edit one that has already been applied.
- Before saying something works, test it against local Supabase.
