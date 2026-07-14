import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { config } from "./config";
import { CcclubClient, CcclubError } from "./ccclub";
import { LinkStore } from "./links";
import { commands, type BotContext } from "./commands";

const ctx: BotContext = {
  config,
  ccclub: new CcclubClient(config.apiUrl, config.tzOffsetMin),
  links: new LinkStore(config.linksPath),
};

const registry = new Map(commands.map((c) => [c.data.name, c]));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

client.once(Events.ClientReady, (c) => {
  console.log(`Logged in as ${c.user.tag} · tracking group "${config.groupCode}" at ${config.apiUrl}`);
});

// Route each slash command to its handler, surfacing errors back to the user.
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = registry.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction, ctx);
  } catch (err) {
    console.error(`Error in /${interaction.commandName}:`, err);
    const message = err instanceof CcclubError ? err.message : "Something went wrong running that command.";
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(message).catch(() => {});
    } else {
      await interaction.reply({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});

client.login(config.token);
