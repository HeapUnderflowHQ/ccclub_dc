import { afterEach, describe, expect, it, vi } from "vitest";
import { CcclubClient, CcclubError, type RankResponse } from "../src/ccclub";

const SAMPLE: RankResponse = {
  group: { name: "Test Group", code: "ABC123", memberCount: 1 },
  period: "all-time",
  start: "2020-01-01T00:00:00.000Z",
  end: "2099-12-31T00:00:00.000Z",
  rankings: [],
};

// Installs a fake global fetch that answers each request via impl(url).
function stubFetch(impl: (url: URL) => Response | Promise<Response>) {
  const mock = vi.fn((input: unknown) => Promise.resolve(impl(new URL(String(input)))));
  vi.stubGlobal("fetch", mock);
  return mock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CcclubClient.getRankings", () => {
  it("builds the /api/rank/:code URL with the period query", async () => {
    const mock = stubFetch(() => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const client = new CcclubClient("https://example.test");
    await client.getRankings("ABC123", "weekly");

    const url = new URL(String(mock.mock.calls[0]![0]));
    expect(url.origin).toBe("https://example.test");
    expect(url.pathname).toBe("/api/rank/ABC123");
    expect(url.searchParams.get("period")).toBe("weekly");
    expect(url.searchParams.has("tz")).toBe(false);
  });

  it("includes the tz param only when a nonzero offset is configured", async () => {
    const mock = stubFetch(() => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    await new CcclubClient("https://example.test", 60).getRankings("ABC123");
    const url = new URL(String(mock.mock.calls[0]![0]));
    expect(url.searchParams.get("tz")).toBe("60");
    expect(url.searchParams.get("period")).toBe("all-time");
  });

  it("returns the parsed rankings payload on success", async () => {
    stubFetch(() => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const data = await new CcclubClient("https://example.test").getRankings("ABC123");
    expect(data.group.code).toBe("ABC123");
  });

  it("maps a 404 to a helpful CcclubError", async () => {
    stubFetch(() => new Response("nope", { status: 404 }));
    const client = new CcclubClient("https://example.test");
    await expect(client.getRankings("BAD")).rejects.toThrowError(CcclubError);
    await expect(client.getRankings("BAD")).rejects.toThrow(/not found/i);
  });

  it("maps other non-OK statuses to a CcclubError", async () => {
    stubFetch(() => new Response("boom", { status: 500 }));
    await expect(new CcclubClient("https://example.test").getRankings("ABC123")).rejects.toThrow(/500/);
  });

  it("wraps network failures in a CcclubError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("ECONNREFUSED"))),
    );
    await expect(new CcclubClient("https://example.test").getRankings("ABC123")).rejects.toThrowError(CcclubError);
  });
});
