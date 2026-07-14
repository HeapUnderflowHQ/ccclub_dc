import type { RankingEntry } from "./ccclub";

export interface Aggregate {
  totalCostUSD: number;
  totalTokens: number;
  count: number;
  topSpender: RankingEntry | undefined;
}

// Pure sum over a set of ranking entries — the logic behind /report. Kept free
// of discord.js so it can be unit-tested directly.
export function aggregate(entries: RankingEntry[]): Aggregate {
  return {
    totalCostUSD: entries.reduce((sum, e) => sum + e.costUSD, 0),
    totalTokens: entries.reduce((sum, e) => sum + e.totalTokens, 0),
    count: entries.length,
    topSpender: [...entries].sort((a, b) => b.costUSD - a.costUSD)[0],
  };
}
