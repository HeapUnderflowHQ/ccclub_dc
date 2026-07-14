import "dotenv/config";
import { REST } from "@discordjs/rest";
import { Routes } from "discord-api-types/v10";
import { commands } from "./commands";

// One-off registration script, run locally with `pnpm deploy-commands` (not on
// the Worker). With DISCORD_GUILD_ID set, commands register to that guild
// instantly (best for dev). Without it, they register globally (~1h propagation).
const token = process.env.DISCORD_BOT_TOKEN;
const clientId = process.env.DISCORD_APP_ID;
const guildId = process.env.DISCORD_GUILD_ID ?? "";
if (!token || !clientId) {
  throw new Error("Missing DISCORD_BOT_TOKEN and/or DISCORD_APP_ID (see .env.example)");
}

const body = commands.map((c) => c.data.toJSON());
const rest = new REST({ version: "10" }).setToken(token);

const route = guildId
  ? Routes.applicationGuildCommands(clientId, guildId)
  : Routes.applicationCommands(clientId);

await rest.put(route, { body });
console.log(`Registered ${body.length} command(s) ${guildId ? `to guild ${guildId}` : "globally"}.`);
