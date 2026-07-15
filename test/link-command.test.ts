import { describe, expect, it } from "vitest";
import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  InteractionType,
  type APIApplicationCommandInteraction,
} from "discord-api-types/v10";
import { commands } from "../src/commands";
import { LinkStore, type Link } from "../src/links";
import { PendingLinkStore } from "../src/pending-links";
import { CommandInput } from "../src/interactions";
import type { RankingEntry } from "../src/ccclub";
import { makeKV } from "./kv-mock";

const linkCommand = commands.find((c) => c.data.name === "link")!;
const usageCommand = commands.find((c) => c.data.name === "usage")!;

// Builds a CommandInput for `/link name:<name>` invoked by <userId>.
function linkInput(name: string, userId = "caller"): CommandInput {
  return new CommandInput({
    id: "1",
    application_id: "app",
    type: InteractionType.ApplicationCommand,
    token: "tok",
    version: 1,
    app_permissions: "0",
    locale: "en-US",
    entitlements: [],
    authorizing_integration_owners: {},
    guild_id: "g1",
    member: { user: { id: userId } },
    data: {
      id: "c",
      name: "link",
      type: ApplicationCommandType.ChatInput,
      options: [{ name: "name", type: ApplicationCommandOptionType.String, value: name }],
    },
  } as unknown as APIApplicationCommandInteraction);
}

// Builds a CommandInput for `/usage` targeting the caller.
function usageInput(userId = "caller"): CommandInput {
  return new CommandInput({
    id: "1",
    application_id: "app",
    type: InteractionType.ApplicationCommand,
    token: "tok",
    version: 1,
    app_permissions: "0",
    locale: "en-US",
    entitlements: [],
    authorizing_integration_owners: {},
    guild_id: "g1",
    member: { user: { id: userId } },
    data: { id: "c", name: "usage", type: ApplicationCommandType.ChatInput, options: [] },
  } as unknown as APIApplicationCommandInteraction);
}

// A RankingEntry with harmless defaults; pass only the fields a test cares about.
function entry(over: Partial<RankingEntry>): RankingEntry {
  return {
    rank: 1,
    userId: "u",
    displayName: "Alice",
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

// A BotContext-shaped stub: a fake ccclub returning `rankings`, plus real
// Link/PendingLink stores over the given in-memory KV.
function ctxWith(kv: KVNamespace, rankings: RankingEntry[]) {
  return {
    config: { groupCode: "code" } as never,
    ccclub: {
      async getRankings() {
        return {
          group: { name: "Group", code: "code", memberCount: rankings.length },
          period: "all-time" as const,
          start: "",
          end: "",
          rankings,
        };
      },
    } as never,
    links: new LinkStore(kv),
    pending: new PendingLinkStore(kv),
  };
}

describe("/link ambiguity flow", () => {
  it("0 matches → not-found reply, nothing linked", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [entry({ userId: "u1", displayName: "Bob" })]);
    const reply = await linkCommand.run(linkInput("Nobody"), ctx);
    expect(reply.content).toContain("No member named");
    expect(reply.components).toBeUndefined();
    expect(await ctx.links.get("caller")).toBeUndefined();
  });

  it("1 match, not previously linked → links immediately", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [entry({ userId: "u1", displayName: "Alice" })]);
    const reply = await linkCommand.run(linkInput("alice"), ctx);
    expect(reply.content).toContain("Linked");
    expect(reply.components).toBeUndefined();
    expect(await ctx.links.get("caller")).toEqual({ v: 2, members: [{ userId: "u1", displayName: "Alice" }] });
  });

  it("1 match, already linked to the SAME identity → no prompt, no change", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [entry({ userId: "u1", displayName: "Alice" })]);
    await ctx.links.set("caller", { v: 2, members: [{ userId: "u1", displayName: "Alice" }] });
    const reply = await linkCommand.run(linkInput("alice"), ctx);
    expect(reply.content).toContain("already linked");
    expect(reply.components).toBeUndefined();
  });

  it("1 match that is one of several linked identities → preserves the others (no silent shrink)", async () => {
    const kv = makeKV();
    // Leaderboard now shows only u1 under the name; the caller is linked to both u1 and u2.
    const ctx = ctxWith(kv, [entry({ userId: "u1", displayName: "Alice" })]);
    await ctx.links.set("caller", {
      v: 2,
      members: [
        { userId: "u1", displayName: "Alice" },
        { userId: "u2", displayName: "Alice" },
      ],
    });
    const reply = await linkCommand.run(linkInput("alice"), ctx);
    expect(reply.components).toBeUndefined();
    // Both identities are still linked — the record was not rewritten to just u1.
    expect((await ctx.links.get("caller"))?.members.map((m) => m.userId)).toEqual(["u1", "u2"]);
  });

  it("1 match, already linked to a DIFFERENT identity → overwrite prompt, no link change yet", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [entry({ userId: "u2", displayName: "Bob" })]);
    await ctx.links.set("caller", { v: 2, members: [{ userId: "u1", displayName: "Alice" }] });
    const reply = await linkCommand.run(linkInput("Bob"), ctx);
    expect(reply.components).toBeDefined();
    expect(reply.components!.length).toBeGreaterThan(0);
    // Existing link untouched until confirmed.
    expect(await ctx.links.get("caller")).toEqual({ v: 2, members: [{ userId: "u1", displayName: "Alice" }] });
    // A pending record was written.
    const listed = await (kv as unknown as { list(o: { prefix: string }): Promise<{ keys: { name: string }[] }> }).list({
      prefix: "linkpending:",
    });
    expect(listed.keys.length).toBe(1);
  });

  it("N ≥ 2 matches → embed + buttons, pending record holds all members, no link yet", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [
      entry({ rank: 3, userId: "u1", displayName: "Alice", costUSD: 12.5 }),
      entry({ rank: 7, userId: "u2", displayName: "Alice", costUSD: 4 }),
      entry({ rank: 9, userId: "u3", displayName: "Alice", costUSD: 1 }),
    ]);
    const reply = await linkCommand.run(linkInput("alice"), ctx);
    expect(reply.embeds?.length).toBe(1);
    expect(reply.components?.length).toBeGreaterThan(0);
    expect(await ctx.links.get("caller")).toBeUndefined();

    const listed = await (kv as unknown as { list(o: { prefix: string }): Promise<{ keys: { name: string }[] }> }).list({
      prefix: "linkpending:",
    });
    expect(listed.keys.length).toBe(1);
    const token = listed.keys[0]!.name.slice("linkpending:".length);
    const pending = await ctx.pending.get(token);
    expect(pending?.members.map((m) => m.userId)).toEqual(["u1", "u2", "u3"]);
  });
});

describe("/usage with multi-identity links", () => {
  it("renders one field per linked identity", async () => {
    const kv = makeKV();
    const ctx = ctxWith(kv, [
      entry({ rank: 3, userId: "u1", displayName: "Alice", costUSD: 12.5, totalTokens: 100 }),
      entry({ rank: 7, userId: "u2", displayName: "Alice", costUSD: 4, totalTokens: 40 }),
    ]);
    const linkRec: Link = {
      v: 2,
      members: [
        { userId: "u1", displayName: "Alice" },
        { userId: "u2", displayName: "Alice" },
      ],
    };
    await ctx.links.set("caller", linkRec);
    const reply = await usageCommand.run(usageInput(), ctx);
    expect(reply.embeds?.length).toBe(1);
    expect(reply.embeds![0]!.fields?.length).toBe(2);
  });
});
