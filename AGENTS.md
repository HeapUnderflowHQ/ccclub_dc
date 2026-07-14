# AGENTS.md

## Package manager

This project uses **pnpm** — not npm or yarn. Use `pnpm install`, `pnpm add <pkg>`, `pnpm <script>`. Do not create or commit a `package-lock.json` or `yarn.lock`; the lockfile is `pnpm-lock.yaml`.

## Scripts

The bot runs on **Cloudflare Workers** (HTTP Interactions endpoint), not a long-lived Node process.

- `pnpm dev` — run the Worker locally (`wrangler dev`)
- `pnpm deploy` — deploy the Worker (`wrangler deploy`)
- `pnpm deploy-commands` — register Discord slash commands (a one-off local Node script; reads `.env`)
- `pnpm typecheck` — type-check with `tsc --noEmit`
- `pnpm test` — run the Vitest suite once; `pnpm test:watch` for watch mode

Worker secrets (`wrangler secret put …`): `DISCORD_PUBLIC_KEY`, `DISCORD_APP_ID`, `DISCORD_BOT_TOKEN`. Locally these go in `.dev.vars` (see `.dev.vars.example`). Non-secret vars + the `LINKS` KV binding live in `wrangler.jsonc`.

## Code style

- **Every function gets a brief, human-readable comment directly above it** — one line where possible, saying what it does or why it exists in plain language. Don't just restate the signature; explain intent. This applies to helpers, methods, and command handlers alike.

## Git conventions

- **Commit messages** use a conventional-commit prefix: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:` (e.g. `feat: add /leaderboard command`).
- **Branch / worktree names** are descriptive and kebab-cased (e.g. `feat/scheduled-leaderboard`, `fix/link-name-matching`), not `patch-1` or throwaway names.
- **Never push, or open an issue or PR directly on GitHub, unless the user explicitly asks.** Local commits are fine; anything that leaves the machine or hits GitHub requires an explicit request.
- **Prefer several small, categorized commits over one big one.** You do not need to cram every change into a single commit. When work spans categories, split it into separate commits — by type of change (chore/rename, feature, tests, docs/comments) or by functionality — so each commit is coherent on its own and carries the matching conventional-commit prefix. Don't bundle unrelated changes together just to reduce the commit count.

## Post-MVP notes

- **ccclub coupling.** `src/ccclub.ts` hand-maintains a typed client + a subset of ccclub's types against the public `GET /api/rank/:code`, because ccclub currently ships nothing importable (`@ccclub/shared` is unpublished; the `ccclub` CLI package is bin-only, `exports: null`). This works for an MVP but the types can silently drift from upstream. Post-MVP, stop maintaining a drifting copy by either:
  - **Upstreaming** — open a PR to [ccclub](https://github.com/mazzzystar/ccclub) to publish `@ccclub/shared` (types) and/or expose a small documented read client / stable API contract, then depend on it; or
  - **Forking** ccclub and self-hosting, consuming its `shared` package directly.
- Until then, treat `src/ccclub.ts` as the single choke point for the ccclub contract, and prefer adding **runtime validation** (e.g. zod) there over trusting the `as RankResponse` cast.

See CLAUDE.md for architecture.
