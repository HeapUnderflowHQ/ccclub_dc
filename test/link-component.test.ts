import { describe, expect, it } from "vitest";
import { handleLinkComponent } from "../src/commands";
import { LinkStore } from "../src/links";
import { PendingLinkStore } from "../src/pending-links";
import { makeKV } from "./kv-mock";

// The stores handleLinkComponent needs, sharing one in-memory KV namespace.
function makeCtx() {
  const kv = makeKV();
  return { links: new LinkStore(kv), pending: new PendingLinkStore(kv) };
}

describe("handleLinkComponent", () => {
  it("link_confirm stores all pending members, clears buttons, deletes the pending record", async () => {
    const ctx = makeCtx();
    const members = [
      { userId: "u1", displayName: "Alice" },
      { userId: "u2", displayName: "Alice" },
    ];
    const token = await ctx.pending.create("caller", members);

    const reply = await handleLinkComponent(`link_confirm:${token}`, "caller", ctx);

    expect(reply.content).toContain("Linked");
    expect(reply.components).toEqual([]); // buttons removed
    expect(await ctx.links.get("caller")).toEqual({ v: 2, members });
    expect(await ctx.pending.get(token)).toBeUndefined();
  });

  it("link_cancel links nothing, clears buttons, deletes the pending record", async () => {
    const ctx = makeCtx();
    const token = await ctx.pending.create("caller", [{ userId: "u1", displayName: "Alice" }]);

    const reply = await handleLinkComponent(`link_cancel:${token}`, "caller", ctx);

    expect(reply.content).toContain("cancelled");
    expect(reply.components).toEqual([]);
    expect(await ctx.links.get("caller")).toBeUndefined();
    expect(await ctx.pending.get(token)).toBeUndefined();
  });

  it("an unknown/expired token yields an expiry message", async () => {
    const ctx = makeCtx();
    const reply = await handleLinkComponent("link_confirm:does-not-exist", "caller", ctx);
    expect(reply.content).toContain("expired");
    expect(await ctx.links.get("caller")).toBeUndefined();
  });

  it("a click by a different user is rejected and leaves the pending record intact", async () => {
    const ctx = makeCtx();
    const token = await ctx.pending.create("caller", [{ userId: "u1", displayName: "Alice" }]);

    const reply = await handleLinkComponent(`link_confirm:${token}`, "intruder", ctx);

    expect(reply.content).not.toContain("Linked");
    expect(await ctx.links.get("caller")).toBeUndefined();
    // Real caller can still resolve it later.
    expect(await ctx.pending.get(token)).toBeDefined();
  });
});
