// Cloudflare Worker bindings. Secrets are set with `wrangler secret put <NAME>`;
// plaintext vars live in wrangler.jsonc; LINKS is a KV namespace binding.
export interface Env {
  // KV namespace holding the discord_id -> ccclub identity link map.
  LINKS: KVNamespace;

  // Secrets (wrangler secret put ...)
  DISCORD_PUBLIC_KEY: string; // Ed25519 public key — verifies incoming interactions
  DISCORD_APP_ID: string; // application id — used to edit the deferred reply
  DISCORD_BOT_TOKEN: string; // bot token — used to list guild members for /report role

  // Vars (wrangler.jsonc / .dev.vars) — optional, defaults applied in buildConfig.
  CCCLUB_GROUP_CODE?: string;
  CCCLUB_API_URL?: string;
  TZ_OFFSET_MIN?: string;
  LEADERBOARD_DEFAULT_PERIOD?: string;
}
