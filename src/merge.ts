import type { RankingEntry } from "./ccclub";

// ccclub display names aren't unique — the same person can surface as several
// ranking entries (e.g. distinct userIds sharing one name). For a by-name view
// like the leaderboard we fold those into a single row: usage fields are summed,
// identity/representative fields come from the highest-cost entry, then rows are
// re-sorted by cost and re-ranked. Pure so it can be unit-tested directly.
export function mergeByDisplayName(entries: RankingEntry[]): RankingEntry[] {
  const groups = new Map<string, RankingEntry[]>();
  for (const e of entries) {
    const key = e.displayName.trim().toLowerCase();
    const group = groups.get(key);
    if (group) group.push(e);
    else groups.set(key, [e]);
  }

  const merged = [...groups.values()].map((group) => {
    // Representative (name, avatar, plan, url, …) comes from the biggest spender.
    const [rep, ...rest] = [...group].sort((a, b) => b.costUSD - a.costUSD);
    if (rest.length === 0) return rep!;

    const sum = (pick: (e: RankingEntry) => number | undefined) =>
      group.reduce((total, e) => total + (pick(e) ?? 0), 0);
    const hasField = (pick: (e: RankingEntry) => unknown) => group.some((e) => pick(e) != null);
    const union = (pick: (e: RankingEntry) => string[] | undefined) => [
      ...new Set(group.flatMap((e) => pick(e) ?? [])),
    ];
    const latest = (pick: (e: RankingEntry) => string | undefined) =>
      group.map(pick).filter((v): v is string => v != null).sort().at(-1);

    return {
      ...rep!,
      totalTokens: sum((e) => e.totalTokens),
      inputTokens: sum((e) => e.inputTokens),
      outputTokens: sum((e) => e.outputTokens),
      reasoningTokens: hasField((e) => e.reasoningTokens) ? sum((e) => e.reasoningTokens) : undefined,
      costUSD: sum((e) => e.costUSD),
      monthlyCostUSD: hasField((e) => e.monthlyCostUSD) ? sum((e) => e.monthlyCostUSD) : undefined,
      entryCount: sum((e) => e.entryCount),
      chatCount: sum((e) => e.chatCount),
      models: union((e) => e.models),
      agents: hasField((e) => e.agents) ? union((e) => e.agents) : rep!.agents,
      lastActiveAt: latest((e) => e.lastActiveAt) ?? rep!.lastActiveAt,
    } satisfies RankingEntry;
  });

  merged.sort((a, b) => b.costUSD - a.costUSD);
  return merged.map((e, i) => ({ ...e, rank: i + 1 }));
}
