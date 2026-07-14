import { Hono } from "hono";
import { verifyKey } from "discord-interactions";
import {
  InteractionResponseType,
  InteractionType,
  MessageFlags,
  type APIInteraction,
} from "discord-api-types/v10";
import { REST } from "@discordjs/rest";
import { API } from "@discordjs/core/http-only";
import type { Env } from "./env";
import { buildConfig } from "./config";
import { CcclubClient, CcclubError } from "./ccclub";
import { LinkStore } from "./links";
import { CommandInput } from "./interactions";
import { commands, type BotContext } from "./commands";

const registry = new Map(commands.map((c) => [c.data.name, c]));

const app = new Hono<{ Bindings: Env }>();

// Discord POSTs every slash command here. We verify the Ed25519 signature,
// answer PINGs, then ACK-defer and finish the work in waitUntil (editing the
// reply once the ccclub/KV calls return) so we never miss the 3-second deadline.
app.post("/", async (c) => {
  const signature = c.req.header("x-signature-ed25519");
  const timestamp = c.req.header("x-signature-timestamp");
  const body = await c.req.text();
  if (!signature || !timestamp || !(await verifyKey(body, signature, timestamp, c.env.DISCORD_PUBLIC_KEY))) {
    return c.text("invalid request signature", 401);
  }

  const interaction = JSON.parse(body) as APIInteraction;

  if (interaction.type === InteractionType.Ping) {
    return c.json({ type: InteractionResponseType.Pong });
  }

  if (interaction.type === InteractionType.ApplicationCommand) {
    const command = registry.get(interaction.data.name);
    const api = new API(new REST({ version: "10" }).setToken(c.env.DISCORD_BOT_TOKEN));

    if (!command) {
      return c.json({
        type: InteractionResponseType.ChannelMessageWithSource,
        data: { content: "Unknown command.", flags: MessageFlags.Ephemeral },
      });
    }

    const config = buildConfig(c.env);
    const ctx: BotContext = {
      config,
      ccclub: new CcclubClient(config.apiUrl, config.tzOffsetMin),
      links: new LinkStore(c.env.LINKS),
    };
    const input = new CommandInput(interaction);

    c.executionCtx.waitUntil(
      command
        .run(input, ctx)
        .catch((err) => {
          console.error(`Error in /${interaction.data.name}:`, err);
          const message = err instanceof CcclubError ? err.message : "Something went wrong running that command.";
          return { content: message };
        })
        .then((payload) => api.interactions.editReply(c.env.DISCORD_APP_ID, interaction.token, payload)),
    );

    return c.json({
      type: InteractionResponseType.DeferredChannelMessageWithSource,
      data: command.ephemeral ? { flags: MessageFlags.Ephemeral } : {},
    });
  }

  return c.text("unhandled interaction type", 400);
});

export default app;
