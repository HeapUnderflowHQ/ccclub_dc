# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`ccclub_dc` is an **MVP thin Discord bot** that surfaces **Claude Code (and other coding-agent) usage** inside Discord. It does **not** collect usage or run a backend of its own — it is a read-only client over the public **[ccclub](https://github.com/mazzzystar/ccclub)** API. Scope is deliberately minimal; prefer the smallest change that keeps the three commands working over new infrastructure.

Three features:
1. **Link Discord ⇄ ccclub identity** — `/link <name>` binds a `discord_id` to a ccclub member.
2. **Per-user usage** — `/usage [member]` shows one member's tokens/cost/quota.
3. **Role / whole-server reports** — `/report role|server` aggregates usage.

## How it works (the whole architecture)

The bot runs **serverless on Cloudflare Workers** via Discord's **HTTP Interactions** model — Discord POSTs each signed slash command to the Worker; there is no gateway/WebSocket and no long-lived process. This mirrors upstream ccclub's own stack (a Cloudflare Worker: Hono + KV), so the two are easy to merge or decouple later.

```
Each user runs ccclub's CLI (npx ccclub join <code>)  ──▶  ccclub.dev  (collection + storage + pricing)
                                                               │  GET /api/rank/:code  (public, no auth)
Discord ──POST signed interaction──▶ Worker (Hono, src/worker.ts) ┘
   ├─ verify Ed25519 signature (discord-interactions) · PING → PONG
   └─ ACK-defer (type 5), then in waitUntil: run the command, edit the reply
```

- **We own no collection and no pricing.** ccclub's CLI reads local agent logs (Claude Code, Codex, OpenCode, Amp, pi) and ships privacy-safe 30-min aggregates to ccclub.dev, which computes cache-aware cost and plan-based ROI. The bot only *reads* the result.
- **The single dependency on ccclub is `GET /api/rank/:code`** (verified public — it powers ccclub's web dashboard). Base URL is `CCCLUB_API_URL` (default `https://ccclub.dev`); the group is `CCCLUB_GROUP_CODE` (a 6-char invite code, or `global`). The typed client + response shape live in `src/ccclub.ts` — that file is the contract; if ccclub's API changes, it changes here.
- **Always-defer.** Every command ACK-defers immediately (meeting Discord's 3-second deadline), then the slow ccclub/KV/member work runs in `waitUntil` and edits the reply via `@discordjs/rest` + `@discordjs/core/http-only`. Commands are transport-agnostic: each `run(input, ctx)` returns a `ReplyPayload` and never touches a live interaction (`src/interactions.ts` adapts the raw payload; `src/commands.ts` holds the handlers).
- **Identity is self-asserted.** ccclub members are just display names, so `/link` matches a name against current rankings and stores `discord_id → { userId, displayName }` in **Workers KV** (`src/links.ts`, one `link:<discordId>` entry per user, `LINKS` binding). Good enough for an MVP; harden later if trust matters.
- **Role/server aggregation is bot-side at query time.** `/report role` lists guild members via REST (`api.guilds.getMembers`, paginated — no gateway cache), maps them through the link store to `userId`s, and sums their ranking entries. Role membership is never persisted. This needs the **Server Members privileged intent** enabled in the Discord Developer Portal and `DISCORD_BOT_TOKEN` as a Worker secret.

## Layout

`src/worker.ts` (Hono fetch handler: verify → PING → defer + dispatch) · `src/interactions.ts` (`CommandInput` option adapter + `ReplyPayload`) · `src/commands.ts` (all slash commands + embeds) · `src/ccclub.ts` (API client + types) · `src/links.ts` (KV link store) · `src/config.ts` (`buildConfig(env)`) · `src/env.ts` (Worker bindings) · `src/deploy-commands.ts` (register commands, run locally). New commands: add to the `commands` array in `src/commands.ts` — `worker.ts` and `deploy-commands.ts` both consume it, so registration + routing are automatic.

## Commands

Package manager is **pnpm** (see AGENTS.md). Node 20+ for tooling; the Worker runs on `workerd`.

- `pnpm install`
- `pnpm deploy-commands` — register slash commands (guild-scoped if `DISCORD_GUILD_ID` set, else global); reads `.env`
- `pnpm dev` — run the Worker locally (`wrangler dev`); `pnpm deploy` — deploy it
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm test` — Vitest suite (`test/`, watch with `pnpm test:watch`)

Tests cover the pure logic seams only — `format`, `links` (in-memory KV mock), `ccclub` (mocked `fetch`), `aggregate` (the `/report` math), and the `interactions` option adapter. The Hono/Discord glue (`worker.ts`) is intentionally untested; keep new *logic* in pure functions/adapters so it stays testable without mocking Discord.

**Config split:** the Worker reads its runtime config + secrets from bindings (`wrangler.jsonc` vars + `wrangler secret`; locally from `.env.dev`, loaded by `pnpm dev` = `wrangler dev --env dev` — see `.env.dev.example`). The local `pnpm deploy-commands` script reads `.env` (copy `.env.example` → `.env`). Keys are unified on the Worker's names (`DISCORD_BOT_TOKEN`, `DISCORD_APP_ID`), so `.env` holds them once and `wrangler dev --env dev` merges `.env` under `.env.dev` — meaning `.env.dev` only adds the Worker-only `DISCORD_PUBLIC_KEY`. Re-register (`pnpm deploy-commands`) whenever a command's name/options/description change. Set the deployed Worker URL as the app's **Interactions Endpoint URL** in the Developer Portal.

## Agent skills

### Issue tracker

Issues and PRDs are tracked as GitHub issues in `HeapUnderflowHQ/ccclub_dc` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default canonical labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
