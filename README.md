# ccclub_dc

A small Discord bot that surfaces **Claude Code (and other coding-agent) usage** inside Discord — leaderboards, per-user stats, and role/server reports.

It is an **MVP thin client**: it collects nothing and runs no backend of its own. Every user runs the [ccclub](https://github.com/mazzzystar/ccclub) CLI, which ships privacy-safe usage aggregates to ccclub.dev; this bot only *reads* that data back and renders it in Discord.

It runs **serverless on Cloudflare Workers** using Discord's HTTP Interactions model (no gateway, no always-on process) — the same stack ccclub itself uses (a Cloudflare Worker with Hono + KV).

```
Each user runs ccclub's CLI (npx ccclub join <id>)  ──▶  ccclub.dev  (collection · storage · pricing)
                                                             │  GET /api/rank/:code  (public, no auth)
Discord ──POST signed interaction──▶ Worker (Hono) ──────────┘
   └─ verify · defer · read rankings · render leaderboards / usage / reports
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

**Prerequisites:** Node 20+, [pnpm](https://pnpm.io), a [Cloudflare](https://dash.cloudflare.com) account + [wrangler](https://developers.cloudflare.com/workers/wrangler/), a Discord application/bot, and a ccclub group (`npx ccclub init` gives you a 6-char code).

1. **Install**
   ```bash
   pnpm install
   ```
2. **Create the KV namespace** for the link store and paste the returned id into `wrangler.jsonc` (`kv_namespaces[0].id`):
   ```bash
   pnpm wrangler kv namespace create LINKS
   ```
3. **Set Worker secrets** (production) — from your Discord app's *General Information* (Public Key, Application ID) and *Bot* (Token) pages:
   ```bash
   pnpm wrangler secret put DISCORD_PUBLIC_KEY
   pnpm wrangler secret put DISCORD_APP_ID
   pnpm wrangler secret put DISCORD_BOT_TOKEN
   ```
   For local `wrangler dev`, copy `.dev.vars.example` → `.dev.vars` instead. Non-secret config (`CCCLUB_GROUP_CODE`, `CCCLUB_API_URL`, `TZ_OFFSET_MIN`, `LEADERBOARD_DEFAULT_PERIOD`) lives in `wrangler.jsonc` `vars`.
4. **Configure the registration script** — copy `.env.example` → `.env` and fill in `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and optionally `DISCORD_GUILD_ID` (a test server ID registers commands **instantly**; blank = global, ~1h to propagate). This is used only by `pnpm deploy-commands`.
5. **Invite the bot** with the `bot` **and** `applications.commands` scopes, and enable the **Server Members Intent** in the Developer Portal (needed for `/report role`).
6. **Register commands**
   ```bash
   pnpm deploy-commands
   ```
   Re-run whenever a command's name/options/description changes.
7. **Deploy** and point Discord at it:
   ```bash
   pnpm deploy          # or: pnpm dev  (local, needs a public tunnel — see below)
   ```
   Copy the deployed Worker URL into your Discord app's **Interactions Endpoint URL** (*General Information*). Discord sends a signed `PING` on save — the URL is accepted only if the Worker verifies it and returns `PONG`.

   For local iteration, run `pnpm dev` and expose it publicly (e.g. `cloudflared tunnel --url http://localhost:8787`), then set that tunnel URL as the Interactions Endpoint URL.

Each member whose usage you want tracked installs the ccclub CLI themselves (`npx ccclub join <id>` — see `/club`) — the bot only reads what ccclub has already collected.

## Scripts

- `pnpm dev` — run the Worker locally (`wrangler dev`)
- `pnpm deploy` — deploy the Worker (`wrangler deploy`)
- `pnpm deploy-commands` — register slash commands
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm test` — Vitest suite (`pnpm test:watch` for watch mode)

## Project layout

| File | Responsibility |
|---|---|
| `src/worker.ts` | Hono fetch handler: verify signature → PING → defer + dispatch. |
| `src/interactions.ts` | `CommandInput` option adapter + `ReplyPayload` (transport-agnostic). |
| `src/commands.ts` | All slash commands and their embeds. |
| `src/ccclub.ts` | Typed read-only client for `GET /api/rank/:code` — the ccclub contract. |
| `src/links.ts` | Discord ⇄ ccclub link store (Workers KV). |
| `src/aggregate.ts` | Pure `/report` summation logic (unit-tested). |
| `src/config.ts` | `buildConfig(env)` from Worker bindings. |
| `src/env.ts` | Worker bindings (`Env`) type. |
| `src/deploy-commands.ts` | Slash-command registration (local script). |

Tests (`test/`) cover the pure logic seams — `format`, `links` (in-memory KV mock), `ccclub` (mocked `fetch`), `aggregate`, and the `interactions` option adapter. The Hono/Discord glue (`worker.ts`) is intentionally untested; keep new logic in pure functions/adapters so it stays testable without mocking Discord.

## Notes

This is a deliberately minimal MVP. Identity is self-asserted (`/link` trusts a name match against the current rankings) — good enough for a friendly leaderboard, not for anything billing-grade. See `CLAUDE.md` and `AGENTS.md` for architecture and contribution conventions.
