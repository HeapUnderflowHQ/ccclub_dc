# AGENTS.md

## Package manager

This project uses **pnpm** — not npm or yarn. Use `pnpm install`, `pnpm add <pkg>`, `pnpm <script>`. Do not create or commit a `package-lock.json` or `yarn.lock`; the lockfile is `pnpm-lock.yaml`.

## Scripts

- `pnpm dev` — run the bot with watch (tsx)
- `pnpm start` — run the bot once
- `pnpm deploy-commands` — register Discord slash commands
- `pnpm typecheck` — type-check with `tsc --noEmit`

## Git conventions

- **Commit messages** use a conventional-commit prefix: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:` (e.g. `feat: add /leaderboard command`).
- **Branch / worktree names** are descriptive and kebab-cased (e.g. `feat/scheduled-leaderboard`, `fix/link-name-matching`), not `patch-1` or throwaway names.
- **Never push, or open an issue or PR directly on GitHub, unless the user explicitly asks.** Local commits are fine; anything that leaves the machine or hits GitHub requires an explicit request.

See CLAUDE.md for architecture.
