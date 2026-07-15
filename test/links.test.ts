import { describe, expect, it } from "vitest";
import { LinkStore, userIds } from "../src/links";
import { makeKV } from "./kv-mock";

describe("LinkStore", () => {
  it("stores and retrieves a multi-identity link", async () => {
    const store = new LinkStore(makeKV());
    const link = {
      v: 2 as const,
      members: [
        { userId: "u1", displayName: "Alice" },
        { userId: "u2", displayName: "Alice" },
      ],
    };
    await store.set("discord-1", link);
    expect(await store.get("discord-1")).toEqual(link);
  });

  it("migrates a legacy single-identity record on read", async () => {
    const kv = makeKV();
    // Legacy on-disk shape: bare { userId, displayName }, no `v` field.
    await kv.put("link:discord-1", JSON.stringify({ userId: "u1", displayName: "Alice" }));
    const store = new LinkStore(kv);
    expect(await store.get("discord-1")).toEqual({
      v: 2,
      members: [{ userId: "u1", displayName: "Alice" }],
    });
  });

  it("returns undefined for a missing key", async () => {
    const store = new LinkStore(makeKV());
    expect(await store.get("missing")).toBeUndefined();
  });

  it("reverse-looks-up a discord id by any member's userId", async () => {
    const store = new LinkStore(makeKV());
    await store.set("discord-1", {
      v: 2,
      members: [
        { userId: "u1", displayName: "Alice" },
        { userId: "u2", displayName: "Alice" },
      ],
    });
    // u2 is not the first member — reverse lookup must still find it.
    expect(await store.discordIdFor("u2")).toBe("discord-1");
    expect(await store.discordIdFor("nope")).toBeUndefined();
  });

  it("delete reports whether something was removed", async () => {
    const store = new LinkStore(makeKV());
    await store.set("discord-1", { v: 2, members: [{ userId: "u1", displayName: "Alice" }] });
    expect(await store.delete("discord-1")).toBe(true);
    expect(await store.get("discord-1")).toBeUndefined();
    expect(await store.delete("discord-1")).toBe(false);
  });

  it("userIds returns the member userIds in order", () => {
    const link = {
      v: 2 as const,
      members: [
        { userId: "u1", displayName: "Alice" },
        { userId: "u2", displayName: "Alice" },
      ],
    };
    expect(userIds(link)).toEqual(["u1", "u2"]);
  });
});
