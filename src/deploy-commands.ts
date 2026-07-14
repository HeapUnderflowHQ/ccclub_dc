import { REST, Routes } from "discord.js";
import { config } from "./config";
import { commands } from "./commands";

// Registers slash commands. With DISCORD_GUILD_ID set, they register to that
// guild instantly (best for dev). Without it, they register globally, which can
// take up to ~1 hour to propagate.
const body = commands.map((c) => c.data.toJSON());
const rest = new REST().setToken(config.token);

const route = config.guildId
  ? Routes.applicationGuildCommands(config.clientId, config.guildId)
  : Routes.applicationCommands(config.clientId);

await rest.put(route, { body });
console.log(
  `Registered ${body.length} command(s) ${config.guildId ? `to guild ${config.guildId}` : "globally"}.`,
);
