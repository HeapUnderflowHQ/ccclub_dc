import { describe, expect, it } from "vitest";
import {
  ApplicationCommandOptionType,
  ApplicationCommandType,
  ComponentType,
  InteractionType,
  type APIApplicationCommandInteraction,
  type APIMessageComponentInteraction,
} from "discord-api-types/v10";
import { CommandInput, ComponentInput } from "../src/interactions";

const base = {
  id: "1",
  application_id: "app",
  type: InteractionType.ApplicationCommand,
  token: "tok",
  version: 1 as const,
  app_permissions: "0",
  locale: "en-US",
  entitlements: [],
  authorizing_integration_owners: {},
};

// Builds an interaction payload with the given data, cast to the API type.
function make(extra: Record<string, unknown>): APIApplicationCommandInteraction {
  return { ...base, ...extra } as unknown as APIApplicationCommandInteraction;
}

describe("CommandInput", () => {
  it("reads a string option and the guild member's user id", () => {
    const input = new CommandInput(
      make({
        guild_id: "g1",
        member: { user: { id: "u-guild" } },
        data: {
          id: "c",
          name: "link",
          type: ApplicationCommandType.ChatInput,
          options: [{ name: "name", type: ApplicationCommandOptionType.String, value: "Alice" }],
        },
      }),
    );
    expect(input.getString("name")).toBe("Alice");
    expect(input.getString("missing")).toBeUndefined();
    expect(input.userId).toBe("u-guild");
    expect(input.guildId).toBe("g1");
  });

  it("falls back to the top-level user id in a DM", () => {
    const input = new CommandInput(
      make({
        user: { id: "u-dm" },
        data: { id: "c", name: "unlink", type: ApplicationCommandType.ChatInput },
      }),
    );
    expect(input.userId).toBe("u-dm");
    expect(input.guildId).toBeUndefined();
  });

  it("reads a user option", () => {
    const input = new CommandInput(
      make({
        guild_id: "g1",
        member: { user: { id: "caller" } },
        data: {
          id: "c",
          name: "usage",
          type: ApplicationCommandType.ChatInput,
          options: [{ name: "member", type: ApplicationCommandOptionType.User, value: "target-id" }],
        },
      }),
    );
    expect(input.getUser("member")).toEqual({ id: "target-id" });
    expect(input.getUser("absent")).toBeUndefined();
  });

  it("unwraps subcommand options and resolves a role's name", () => {
    const input = new CommandInput(
      make({
        guild_id: "g1",
        member: { user: { id: "u" } },
        data: {
          id: "c",
          name: "report",
          type: ApplicationCommandType.ChatInput,
          options: [
            {
              name: "role",
              type: ApplicationCommandOptionType.Subcommand,
              options: [
                { name: "role", type: ApplicationCommandOptionType.Role, value: "role-1" },
                { name: "period", type: ApplicationCommandOptionType.String, value: "weekly" },
              ],
            },
          ],
          resolved: { roles: { "role-1": { id: "role-1", name: "Admins" } } },
        },
      }),
    );
    expect(input.getSubcommand()).toBe("role");
    expect(input.getRole("role")).toEqual({ id: "role-1", name: "Admins" });
    expect(input.getString("period")).toBe("weekly");
  });
});

// Builds a message-component (button-click) payload, cast to the API type.
function makeComponent(extra: Record<string, unknown>): APIMessageComponentInteraction {
  return {
    ...base,
    type: InteractionType.MessageComponent,
    ...extra,
  } as unknown as APIMessageComponentInteraction;
}

describe("ComponentInput", () => {
  it("reads the custom_id and the guild member's user id", () => {
    const input = new ComponentInput(
      makeComponent({
        guild_id: "g1",
        member: { user: { id: "u-guild" } },
        data: { custom_id: "link_confirm:tok123", component_type: ComponentType.Button },
      }),
    );
    expect(input.customId).toBe("link_confirm:tok123");
    expect(input.userId).toBe("u-guild");
  });

  it("falls back to the top-level user id in a DM", () => {
    const input = new ComponentInput(
      makeComponent({
        user: { id: "u-dm" },
        data: { custom_id: "link_confirm:tok123", component_type: ComponentType.Button },
      }),
    );
    expect(input.userId).toBe("u-dm");
  });
});
