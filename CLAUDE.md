# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`ccclub_dc` is an **MVP thin Discord bot** that surfaces **Claude Code (and other coding-agent) usage** inside Discord. It does **not** collect usage or run a backend of its own — it is a read-only client over the public **[ccclub](https://github.com/mazzzystar/ccclub)** API. Scope is deliberately minimal; prefer the smallest change that keeps the three commands working over new infrastructure.

Three features:
1. **Link Discord ⇄ ccclub identity** — `/link <name>` binds a `discord_id` to a ccclub member.
2. **Per-user usage** — `/usage [member]` shows one member's tokens/cost/quota.
3. **Role / whole-server reports** — `/report role|server` aggregates usage.

## How it works (the whole architecture)

```
Each user runs ccclub's CLI (npx ccclub join <code>)  ──▶  ccclub.dev  (collection + storage + pricing)
                                                               │  GET /api/rank/:code  (public, no auth)
this bot ──── reads rankings ──────────────────────────────────┘
   └─ discord.js slash commands render leaderboards / usage / reports in Discord
```

- **We own no collection and no pricing.** ccclub's CLI reads local agent logs (Claude Code, Codex, OpenCode, Amp, pi) and ships privacy-safe 30-min aggregates to ccclub.dev, which computes cache-aware cost and plan-based ROI. The bot only *reads* the result.
- **The single dependency on ccclub is `GET /api/rank/:code`** (verified public — it powers ccclub's web dashboard). Base URL is `CCCLUB_API_URL` (default `https://ccclub.dev`); the group is `CCCLUB_GROUP_CODE` (a 6-char invite code, or `global`). The typed client + response shape live in `src/ccclub.ts` — that file is the contract; if ccclub's API changes, it changes here.
- **Identity is self-asserted.** ccclub members are just display names, so `/link` matches a name against current rankings and stores `discord_id → { userId, displayName }` in a JSON file (`src/links.ts`, path `LINKS_PATH`). Good enough for an MVP; harden later if trust matters.
- **Role/server aggregation is bot-side at query time.** `/report role` fetches guild members, maps them through the link store to `userId`s, and sums their ranking entries. Role membership is never persisted. This needs the **Server Members privileged intent** enabled in the Discord Developer Portal.

## Layout

`src/index.ts` (client + interaction router) · `src/commands.ts` (all slash commands + embeds) · `src/ccclub.ts` (API client + types) · `src/links.ts` (link store) · `src/config.ts` (env) · `src/deploy-commands.ts` (register commands). New commands: add to the `commands` array in `src/commands.ts` — `index.ts` and `deploy-commands.ts` both consume it, so registration is automatic.

## Commands

Package manager is **pnpm** (see AGENTS.md). Node 20+.

- `pnpm install`
- `pnpm deploy-commands` — register slash commands (guild-scoped if `DISCORD_GUILD_ID` set, else global)
- `pnpm dev` — run with watch; `pnpm start` — run once
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm test` — Vitest suite (`test/`, watch with `pnpm test:watch`)

Tests cover the pure logic seams only — `format`, `links`, `ccclub` (mocked `fetch`), and `aggregate` (the `/report` math, extracted from the handler). The discord.js glue (`index.ts`, handlers) is intentionally untested; keep new *logic* in pure functions like `aggregate` so it stays testable without mocking Discord.

Copy `.env.example` → `.env` before running. Slash commands must be re-registered (`pnpm deploy-commands`) whenever a command's name/options/description change.
