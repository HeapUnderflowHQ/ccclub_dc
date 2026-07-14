import { describe, expect, it } from "vitest";
import { PENDING_TTL_SECONDS, PendingLinkStore } from "../src/pending-links";
import { makeKV } from "./kv-mock";

describe("PendingLinkStore", () => {
  it("roundtrips a pending confirmation through a fresh token", async () => {
    const store = new PendingLinkStore(makeKV());
    const members = [
      { userId: "u1", displayName: "Alice" },
      { userId: "u2", displayName: "Alice" },
    ];
    const token = await store.create("discord-1", members);
    expect(token).toBeTruthy();
    expect(await store.get(token)).toEqual({ discordId: "discord-1", members });
  });

  it("returns undefined for an unknown token", async () => {
    const store = new PendingLinkStore(makeKV());
    expect(await store.get("nope")).toBeUndefined();
  });

  it("delete removes a pending confirmation", async () => {
    const store = new PendingLinkStore(makeKV());
    const token = await store.create("discord-1", [{ userId: "u1", displayName: "Alice" }]);
    await store.delete(token);
    expect(await store.get(token)).toBeUndefined();
  });

  it("writes under a linkpending: key with a 15-minute TTL", async () => {
    const kv = makeKV();
    const store = new PendingLinkStore(kv);
    const token = await store.create("discord-1", [{ userId: "u1", displayName: "Alice" }]);
    expect(kv.puts).toHaveLength(1);
    expect(kv.puts[0]!.key).toBe(`linkpending:${token}`);
    expect(kv.puts[0]!.options).toEqual({ expirationTtl: 900 });
    expect(PENDING_TTL_SECONDS).toBe(900);
  });

  it("returns a different token for each create", async () => {
    const store = new PendingLinkStore(makeKV());
    const a = await store.create("discord-1", [{ userId: "u1", displayName: "Alice" }]);
    const b = await store.create("discord-1", [{ userId: "u1", displayName: "Alice" }]);
    expect(a).not.toBe(b);
  });
});
