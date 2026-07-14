import { describe, expect, it } from "vitest";
import { formatTokens, formatUSD, medal, relativeTime } from "../src/format";

describe("formatTokens", () => {
  it("leaves sub-thousand counts as-is", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(999)).toBe("999");
  });

  it("scales at each threshold boundary", () => {
    expect(formatTokens(1_000)).toBe("1.0K");
    expect(formatTokens(1_500)).toBe("1.5K");
    expect(formatTokens(1_000_000)).toBe("1.00M");
    expect(formatTokens(1_230_000_000)).toBe("1.23B");
    expect(formatTokens(1_000_000_000_000)).toBe("1.00T");
  });

  it("formats a realistic large token count", () => {
    expect(formatTokens(47_231_773_003)).toBe("47.23B");
  });
});

describe("formatUSD", () => {
  it("always shows two decimals with thousands separators", () => {
    expect(formatUSD(0)).toBe("$0.00");
    expect(formatUSD(1_234.5)).toBe("$1,234.50");
    expect(formatUSD(51_857.0183)).toBe("$51,857.02");
  });
});

describe("medal", () => {
  it("returns medals for the top three, code-formatted rank otherwise", () => {
    expect(medal(1)).toBe("🥇");
    expect(medal(2)).toBe("🥈");
    expect(medal(3)).toBe("🥉");
    expect(medal(4)).toBe("`#4`");
    expect(medal(42)).toBe("`#42`");
  });
});

describe("relativeTime", () => {
  it("returns 'unknown' for missing or invalid timestamps", () => {
    expect(relativeTime(undefined)).toBe("unknown");
    expect(relativeTime("not-a-date")).toBe("unknown");
  });

  it("renders a Discord relative timestamp for a valid ISO string", () => {
    expect(relativeTime("2026-07-13T17:34:32.756Z")).toBe("<t:1783964072:R>");
  });
});
