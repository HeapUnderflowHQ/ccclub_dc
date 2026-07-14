// Read-only client for ccclub's public rankings API.
// Verified against https://github.com/mazzzystar/ccclub (packages/shared/src/types.ts):
// GET /api/rank/:code is unauthenticated (it powers the public web dashboard).

export type RankingPeriod = "daily" | "yesterday" | "weekly" | "monthly" | "all-time";

export const PERIODS: RankingPeriod[] = ["daily", "yesterday", "weekly", "monthly", "all-time"];

export interface AgentBreakdown {
  source: string;
  costUSD: number;
  totalTokens: number;
  nonCacheTokens: number;
  chatCount: number;
  entryCount: number;
  percent: number;
}

export interface UsageSnapshot {
  fiveHour: number; // % of 5-hour quota used (0-100)
  sevenDay: number; // % of 7-day quota used (0-100)
  snapshotAt: string;
}

export interface RankingEntry {
  rank: number;
  userId: string;
  displayName: string;
  avatar: string;
  plan?: string;
  url?: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens?: number;
  costUSD: number;
  monthlyCostUSD?: number;
  models: string[];
  agents?: string[];
  agentBreakdown?: AgentBreakdown[];
  entryCount: number;
  chatCount: number;
  usageSnapshot?: UsageSnapshot;
  lastSync?: string;
  lastActiveAt?: string;
  lastActiveSource?: string;
}

export interface RankResponse {
  group: { name: string; code: string; memberCount: number };
  period: RankingPeriod;
  start: string;
  end: string;
  rankings: RankingEntry[];
}

export class CcclubError extends Error {}

export class CcclubClient {
  // baseUrl points at a ccclub deployment; tzOffsetMin shifts report day/week boundaries.
  constructor(
    private readonly baseUrl: string,
    private readonly tzOffsetMin = 0,
  ) {}

  // Fetches a group's leaderboard, mapping HTTP and network failures to CcclubError.
  async getRankings(code: string, period: RankingPeriod = "all-time"): Promise<RankResponse> {
    const url = new URL(`/api/rank/${encodeURIComponent(code)}`, this.baseUrl);
    url.searchParams.set("period", period);
    if (this.tzOffsetMin) url.searchParams.set("tz", String(this.tzOffsetMin));

    let res: Response;
    try {
      res = await fetch(url, { headers: { "user-agent": "ccclub_dc" } });
    } catch (cause) {
      throw new CcclubError(`Could not reach ccclub at ${this.baseUrl}`, { cause });
    }
    if (res.status === 404) {
      throw new CcclubError(`Group "${code}" not found. Check CCCLUB_GROUP_CODE.`);
    }
    if (!res.ok) {
      throw new CcclubError(`ccclub API returned ${res.status} for ${url.pathname}`);
    }
    return (await res.json()) as RankResponse;
  }
}
