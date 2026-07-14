import "dotenv/config";
import { PERIODS, type RankingPeriod } from "./ccclub";

// Reads a required env var, throwing a clear error if it's missing.
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var ${name} (see .env.example)`);
  return value;
}

// Reads an env var as a ranking period, falling back if unset or invalid.
function period(name: string, fallback: RankingPeriod): RankingPeriod {
  const value = process.env[name];
  return value && (PERIODS as string[]).includes(value) ? (value as RankingPeriod) : fallback;
}

export const config = {
  token: required("DISCORD_TOKEN"),
  clientId: required("DISCORD_CLIENT_ID"),
  guildId: process.env.DISCORD_GUILD_ID ?? "",
  groupCode: process.env.CCCLUB_GROUP_CODE ?? "global",
  apiUrl: process.env.CCCLUB_API_URL ?? "https://ccclub.dev",
  linksPath: process.env.LINKS_PATH ?? "./data/links.json",
  tzOffsetMin: process.env.TZ_OFFSET_MIN ? Number(process.env.TZ_OFFSET_MIN) : 0,
  leaderboardPeriod: period("LEADERBOARD_DEFAULT_PERIOD", "weekly"),
};

export type Config = typeof config;
