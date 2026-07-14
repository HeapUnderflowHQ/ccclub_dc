import { describe, expect, it } from "vitest";
import { LinkStore } from "../src/links";

// Minimal in-memory KVNamespace: enough of get/put/delete/list for LinkStore.
function makeKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    async get(key: string, type?: unknown) {
      const value = store.get(key);
      if (value === undefined) return null;
      return type === "json" ? JSON.parse(value) : value;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list(opts?: { prefix?: string }) {
      const prefix = opts?.prefix ?? "";
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true, cacheStatus: null };
    },
  } as unknown as KVNamespace;
}

describe("LinkStore", () => {
  it("stores and retrieves a link", async () => {
    const store = new LinkStore(makeKV());
    await store.set("discord-1", { userId: "u1", displayName: "Alice" });
    expect(await store.get("discord-1")).toEqual({ userId: "u1", displayName: "Alice" });
    expect(await store.get("missing")).toBeUndefined();
  });

  it("persists across instances sharing a namespace", async () => {
    const kv = makeKV();
    await new LinkStore(kv).set("discord-1", { userId: "u1", displayName: "Alice" });
    const reloaded = new LinkStore(kv);
    expect(await reloaded.get("discord-1")).toEqual({ userId: "u1", displayName: "Alice" });
  });

  it("reverse-looks-up a discord id by userId", async () => {
    const store = new LinkStore(makeKV());
    await store.set("discord-1", { userId: "u1", displayName: "Alice" });
    await store.set("discord-2", { userId: "u2", displayName: "Bob" });
    expect(await store.discordIdFor("u2")).toBe("discord-2");
    expect(await store.discordIdFor("nope")).toBeUndefined();
  });

  it("delete reports whether something was removed", async () => {
    const store = new LinkStore(makeKV());
    await store.set("discord-1", { userId: "u1", displayName: "Alice" });
    expect(await store.delete("discord-1")).toBe(true);
    expect(await store.get("discord-1")).toBeUndefined();
    expect(await store.delete("discord-1")).toBe(false);
  });
});
