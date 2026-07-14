# AGENTS.md

## Package manager

This project uses **pnpm** — not npm or yarn. Use `pnpm install`, `pnpm add <pkg>`, `pnpm <script>`. Do not create or commit a `package-lock.json` or `yarn.lock`; the lockfile is `pnpm-lock.yaml`.

## Scripts

- `pnpm dev` — run the bot with watch (tsx)
- `pnpm start` — run the bot once
- `pnpm deploy-commands` — register Discord slash commands
- `pnpm typecheck` — type-check with `tsc --noEmit`
- `pnpm test` — run the Vitest suite once; `pnpm test:watch` for watch mode

## Code style

- **Every function gets a brief, human-readable comment directly above it** — one line where possible, saying what it does or why it exists in plain language. Don't just restate the signature; explain intent. This applies to helpers, methods, and command handlers alike.

## Git conventions

- **Commit messages** use a conventional-commit prefix: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:` (e.g. `feat: add /leaderboard command`).
- **Branch / worktree names** are descriptive and kebab-cased (e.g. `feat/scheduled-leaderboard`, `fix/link-name-matching`), not `patch-1` or throwaway names.
- **Never push, or open an issue or PR directly on GitHub, unless the user explicitly asks.** Local commits are fine; anything that leaves the machine or hits GitHub requires an explicit request.
- **Prefer several small, categorized commits over one big one.** You do not need to cram every change into a single commit. When work spans categories, split it into separate commits — by type of change (chore/rename, feature, tests, docs/comments) or by functionality — so each commit is coherent on its own and carries the matching conventional-commit prefix. Don't bundle unrelated changes together just to reduce the commit count.

See CLAUDE.md for architecture.
