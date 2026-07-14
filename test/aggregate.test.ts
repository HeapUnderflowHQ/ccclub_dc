import { describe, expect, it } from "vitest";
import { aggregate } from "../src/aggregate";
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

describe("aggregate", () => {
  it("returns zeroed totals and no top spender for an empty set", () => {
    expect(aggregate([])).toEqual({
      totalCostUSD: 0,
      totalTokens: 0,
      count: 0,
      topSpender: undefined,
    });
  });

  it("sums cost and tokens across entries", () => {
    const result = aggregate([
      entry({ costUSD: 10, totalTokens: 100 }),
      entry({ costUSD: 2.5, totalTokens: 50 }),
    ]);
    expect(result.totalCostUSD).toBe(12.5);
    expect(result.totalTokens).toBe(150);
    expect(result.count).toBe(2);
  });

  it("identifies the highest-cost entry as top spender without mutating input", () => {
    const entries = [
      entry({ displayName: "low", costUSD: 5 }),
      entry({ displayName: "high", costUSD: 99 }),
      entry({ displayName: "mid", costUSD: 40 }),
    ];
    const snapshot = entries.map((e) => e.displayName);
    const result = aggregate(entries);
    expect(result.topSpender?.displayName).toBe("high");
    expect(entries.map((e) => e.displayName)).toEqual(snapshot); // input order preserved
  });
});
