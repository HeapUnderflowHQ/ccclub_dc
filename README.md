# ccclub_dc

A small Discord bot that surfaces **Claude Code (and other coding-agent) usage** inside Discord — leaderboards, per-user stats, and role/server reports.

It is an **MVP thin client**: it collects nothing and runs no backend of its own. Every user runs the [ccclub](https://github.com/mazzzystar/ccclub) CLI, which ships privacy-safe usage aggregates to ccclub.dev; this bot only *reads* that data back and renders it in Discord.

```
Each user runs ccclub's CLI (npx ccclub join <id>)  ──▶  ccclub.dev  (collection · storage · pricing)
                                                             │  GET /api/rank/:code  (public, no auth)
this bot ──── reads rankings ─────────────────────────────────┘
   └─ discord.js slash commands render leaderboards / usage / reports
```

Only aggregated tokens and cost ever leave a machine — no prompts, code, file paths, or project names. See ccclub for its privacy model.

## Commands

| Command | Options | What it does |
|---|---|---|
| `/leaderboard` | `period` | Top 10 members of the group by cost. |
| `/club` | — | Shows the group and its **join code, hidden behind a spoiler**. |
| `/usage` | `member`, `period` | One member's tokens / cost / quota (you by default). |
| `/link` | `name` | Bind your Discord account to a ccclub display name. |
| `/unlink` | — | Remove your link. |
| `/report` | `server` \| `role` (+ `period`) | Aggregate usage across the whole group or a role's linked members. |

`period` is one of Today / Yesterday / This week / This month / All time. Most commands default to **All time**; `/leaderboard` defaults to **This week** (configurable via `LEADERBOARD_DEFAULT_PERIOD`).

## Setup

**Prerequisites:** Node 20+, [pnpm](https://pnpm.io), a Discord application/bot, and a ccclub group (`npx ccclub init` gives you a 6-char code).

1. **Install**
   ```bash
   pnpm install
   ```
2. **Configure** — copy the example env and fill it in:
   ```bash
   cp .env.example .env
   ```
   | Variable | Purpose |
   |---|---|
   | `DISCORD_TOKEN` | Bot token from the Developer Portal. |
   | `DISCORD_CLIENT_ID` | Application (client) ID. |
   | `DISCORD_GUILD_ID` | Your test server's ID — commands register there **instantly**. Leave blank to register globally (~1h to propagate). |
   | `CCCLUB_GROUP_CODE` | The 6-char group code this server tracks, or `global`. |
   | `CCCLUB_API_URL` | ccclub base URL (default `https://ccclub.dev`). |
   | `LINKS_PATH` | Where the Discord ⇄ ccclub link map is stored (default `./data/links.json`). |
   | `TZ_OFFSET_MIN` | Optional timezone offset (minutes) for report day/week boundaries. |
   | `LEADERBOARD_DEFAULT_PERIOD` | Default window for `/leaderboard` when none is chosen (`daily`/`yesterday`/`weekly`/`monthly`/`all-time`; default `weekly`). |
3. **Invite the bot** with the `bot` **and** `applications.commands` scopes, and enable the **Server Members Intent** in the Developer Portal (needed for `/report role`).
4. **Register commands**
   ```bash
   pnpm deploy-commands
   ```
   Re-run this whenever a command's name/options/description changes. Guild-scoped updates are near-instant; if you don't see them, reload Discord (Cmd/Ctrl+R).
5. **Run**
   ```bash
   pnpm dev     # watch mode
   # or: pnpm start
   ```

Each member whose usage you want tracked installs the ccclub CLI themselves (`npx ccclub join <id>` — see `/club`) — the bot only reads what ccclub has already collected.

## Scripts

- `pnpm dev` — run with watch (tsx)
- `pnpm start` — run once
- `pnpm deploy-commands` — register slash commands
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm test` — Vitest suite (`pnpm test:watch` for watch mode)

## Project layout

| File | Responsibility |
|---|---|
| `src/index.ts` | Client bootstrap + interaction router. |
| `src/commands.ts` | All slash commands and their embeds. |
| `src/ccclub.ts` | Typed read-only client for `GET /api/rank/:code` — the ccclub contract. |
| `src/links.ts` | Discord ⇄ ccclub link store (JSON file). |
| `src/aggregate.ts` | Pure `/report` summation logic (unit-tested). |
| `src/config.ts` | Environment config. |
| `src/deploy-commands.ts` | Slash-command registration. |

Tests (`test/`) cover the pure logic seams — `format`, `links`, `ccclub` (mocked `fetch`), and `aggregate`. The discord.js glue is intentionally untested; keep new logic in pure functions so it stays testable without mocking Discord.

## Notes

This is a deliberately minimal MVP. Identity is self-asserted (`/link` trusts a name match against the current rankings) — good enough for a friendly leaderboard, not for anything billing-grade. See `CLAUDE.md` and `AGENTS.md` for architecture and contribution conventions.
