# Yu-Gi-Oh Events

PWA mobile first for Yu-Gi-Oh! tournaments between friends. Next.js 15 + Supabase. The user works in Spanish: UI text, commits and docs are written in Spanish.

## Requirements document (mandatory)

`docs/requisitos.html` is the source of the artifact https://claude.ai/artifact/VJnqr7n13L1XbmrfAX2otp

**Every time you implement, change or remove something, update that document and republish the artifact** (Artifact tool, `file_path: docs/requisitos.html`, `url` set to the link above), within the same task and before closing it:

- Update each affected requirement's status in the `S` object: `done`, `part` (logic or database ready but a screen or part is missing) or `todo`, with a short note saying what exists and what is missing.
- If a requirement, decision or detail changes, update its text as well.
- Keep accurate the lines that say what is tested and what isn't.
- Commit the document together with the code change.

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
