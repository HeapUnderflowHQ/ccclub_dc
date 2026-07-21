import { describe, expect, it } from "vitest";
import { mergeByDisplayName } from "../src/merge";
import type { RankingEntry } from "../src/ccclub";

// Builds a RankingEntry with default fields, overriding only what a test cares about.
function entry(over: Partial<RankingEntry>): RankingEntry {
  return {
    rank: 1,
    userId: "u",
    displayName: "n",
    avatar: "",
    totalTokens: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUSD: 0,
    models: [],
    entryCount: 0,
    chatCount: 0,
    ...over,
  };
}

describe("mergeByDisplayName", () => {
  it("leaves distinct names untouched but re-ranks by cost", () => {
    const merged = mergeByDisplayName([
      entry({ userId: "a", displayName: "alice", costUSD: 5 }),
      entry({ userId: "b", displayName: "bob", costUSD: 20 }),
    ]);
    expect(merged.map((e) => e.displayName)).toEqual(["bob", "alice"]);
    expect(merged.map((e) => e.rank)).toEqual([1, 2]);
  });

  it("sums usage across entries sharing a display name", () => {
    const merged = mergeByDisplayName([
      entry({ userId: "a1", displayName: "sam", costUSD: 10, totalTokens: 100, inputTokens: 60, outputTokens: 40 }),
      entry({ userId: "a2", displayName: "sam", costUSD: 2.5, totalTokens: 50, inputTokens: 30, outputTokens: 20 }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.costUSD).toBe(12.5);
    expect(merged[0]!.totalTokens).toBe(150);
    expect(merged[0]!.inputTokens).toBe(90);
    expect(merged[0]!.outputTokens).toBe(60);
    expect(merged[0]!.rank).toBe(1);
  });

  it("matches names case- and whitespace-insensitively", () => {
    const merged = mergeByDisplayName([
      entry({ userId: "a1", displayName: "Sam", costUSD: 10 }),
      entry({ userId: "a2", displayName: " sam ", costUSD: 5 }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.costUSD).toBe(15);
  });

  it("keeps identity fields from the highest-cost entry and unions models", () => {
    const merged = mergeByDisplayName([
      entry({ userId: "small", displayName: "sam", costUSD: 1, plan: "free", models: ["haiku"] }),
      entry({ userId: "big", displayName: "sam", costUSD: 99, plan: "max", models: ["opus", "haiku"] }),
    ]);
    expect(merged[0]!.userId).toBe("big");
    expect(merged[0]!.plan).toBe("max");
    expect(merged[0]!.models.sort()).toEqual(["haiku", "opus"]);
  });

  it("takes the most recent lastActiveAt across merged entries", () => {
    const merged = mergeByDisplayName([
      entry({ userId: "a1", displayName: "sam", costUSD: 10, lastActiveAt: "2026-01-01T00:00:00Z" }),
      entry({ userId: "a2", displayName: "sam", costUSD: 5, lastActiveAt: "2026-07-01T00:00:00Z" }),
    ]);
    expect(merged[0]!.lastActiveAt).toBe("2026-07-01T00:00:00Z");
  });

  it("does not mutate the input entries", () => {
    const entries = [
      entry({ userId: "a1", displayName: "sam", costUSD: 10, totalTokens: 100 }),
      entry({ userId: "a2", displayName: "sam", costUSD: 5, totalTokens: 50 }),
    ];
    mergeByDisplayName(entries);
    expect(entries.map((e) => e.totalTokens)).toEqual([100, 50]);
  });
});
