import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LinkStore } from "../src/links";

let dir: string;
let path: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "links-"));
  path = join(dir, "links.json");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("LinkStore", () => {
  it("stores and retrieves a link", () => {
    const store = new LinkStore(path);
    store.set("discord-1", { userId: "u1", displayName: "Alice" });
    expect(store.get("discord-1")).toEqual({ userId: "u1", displayName: "Alice" });
    expect(store.get("missing")).toBeUndefined();
  });

  it("persists across instances (reads what a prior instance wrote)", () => {
    new LinkStore(path).set("discord-1", { userId: "u1", displayName: "Alice" });
    const reloaded = new LinkStore(path);
    expect(reloaded.get("discord-1")).toEqual({ userId: "u1", displayName: "Alice" });
  });

  it("reverse-looks-up a discord id by userId", () => {
    const store = new LinkStore(path);
    store.set("discord-1", { userId: "u1", displayName: "Alice" });
    store.set("discord-2", { userId: "u2", displayName: "Bob" });
    expect(store.discordIdFor("u2")).toBe("discord-2");
    expect(store.discordIdFor("nope")).toBeUndefined();
  });

  it("delete reports whether something was removed", () => {
    const store = new LinkStore(path);
    store.set("discord-1", { userId: "u1", displayName: "Alice" });
    expect(store.delete("discord-1")).toBe(true);
    expect(store.get("discord-1")).toBeUndefined();
    expect(store.delete("discord-1")).toBe(false);
  });

  it("falls back to empty when the backing file is corrupt", () => {
    writeFileSync(path, "{ not valid json");
    const store = new LinkStore(path);
    expect(store.get("anything")).toBeUndefined();
  });

  it("creates missing parent directories when saving", () => {
    const nested = join(dir, "a", "b", "links.json");
    const store = new LinkStore(nested);
    expect(() => store.set("discord-1", { userId: "u1", displayName: "Alice" })).not.toThrow();
    expect(new LinkStore(nested).get("discord-1")?.userId).toBe("u1");
  });
});
