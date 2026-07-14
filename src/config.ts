import { PERIODS, type RankingPeriod } from "./ccclub";
import type { Env } from "./env";

// Reads an env var as a ranking period, falling back if unset or invalid.
function period(value: string | undefined, fallback: RankingPeriod): RankingPeriod {
  return value && (PERIODS as string[]).includes(value) ? (value as RankingPeriod) : fallback;
}

// Command-facing runtime config, built per request from the Worker's bindings.
// (Registration-only vars — DISCORD_BOT_TOKEN/APP_ID/GUILD_ID — live in deploy-commands.)
export interface Config {
  groupCode: string;
  apiUrl: string;
  tzOffsetMin: number;
  leaderboardPeriod: RankingPeriod;
  botToken: string;
}

export function buildConfig(env: Env): Config {
  return {
    groupCode: env.CCCLUB_GROUP_CODE ?? "global",
    apiUrl: env.CCCLUB_API_URL ?? "https://ccclub.dev",
    tzOffsetMin: env.TZ_OFFSET_MIN ? Number(env.TZ_OFFSET_MIN) : 0,
    leaderboardPeriod: period(env.LEADERBOARD_DEFAULT_PERIOD, "weekly"),
    botToken: env.DISCORD_BOT_TOKEN,
  };
}
