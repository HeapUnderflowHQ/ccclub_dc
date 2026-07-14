import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";
import type { Config } from "./config";
import { CcclubClient, type RankingEntry, type RankingPeriod } from "./ccclub";
import { LinkStore } from "./links";
import { formatTokens, formatUSD, medal, relativeTime } from "./format";
import { aggregate } from "./aggregate";

export interface BotContext {
  config: Config;
  ccclub: CcclubClient;
  links: LinkStore;
}

export interface Command {
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  execute: (interaction: ChatInputCommandInteraction, ctx: BotContext) => Promise<void>;
}

// Brand color (#DE7356) used for every embed.
const EMBED_COLOR = 0xde7356;

const PERIOD_LABELS: Record<RankingPeriod, string> = {
  daily: "Today",
  yesterday: "Yesterday",
  weekly: "This week",
  monthly: "This month",
  "all-time": "All time",
};

// Reads the chosen time-window option, falling back to the given default (all-time unless overridden).
function periodOf(interaction: ChatInputCommandInteraction, fallback: RankingPeriod = "all-time"): RankingPeriod {
  return (interaction.options.getString("period") as RankingPeriod | null) ?? fallback;
}

// Attaches the shared "period" choice option to a slash command builder.
function addPeriodOption(builder: SlashCommandBuilder): SlashCommandBuilder {
  builder.addStringOption((o) =>
    o
      .setName("period")
      .setDescription("Time window (default: all time)")
      .addChoices(
        { name: "Today", value: "daily" },
        { name: "Yesterday", value: "yesterday" },
        { name: "This week", value: "weekly" },
        { name: "This month", value: "monthly" },
        { name: "All time", value: "all-time" },
      ),
  );
  return builder;
}

// Builds the rich embed showing a single member's usage.
function usageEmbed(entry: RankingEntry, period: RankingPeriod, memberCount: number): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(entry.displayName)
    .setColor(EMBED_COLOR)
    .addFields(
      { name: `Cost (${PERIOD_LABELS[period]})`, value: formatUSD(entry.costUSD), inline: true },
      { name: "Total tokens", value: formatTokens(entry.totalTokens), inline: true },
      { name: "Rank", value: `#${entry.rank} of ${memberCount}`, inline: true },
      {
        name: "Input / Output",
        value: `${formatTokens(entry.inputTokens)} / ${formatTokens(entry.outputTokens)}`,
        inline: true,
      },
    )
    .setFooter({ text: "via ccclub" });

  if (entry.url) embed.setURL(entry.url);
  if (entry.avatar) embed.setThumbnail(entry.avatar);
  if (typeof entry.monthlyCostUSD === "number") {
    embed.addFields({ name: "Monthly cost", value: formatUSD(entry.monthlyCostUSD), inline: true });
  }
  if (entry.agents?.length) {
    embed.addFields({ name: "Agents", value: entry.agents.join(", "), inline: true });
  }
  if (entry.usageSnapshot) {
    embed.addFields({
      name: "Quota used (5h / 7d)",
      value: `${entry.usageSnapshot.fiveHour}% / ${entry.usageSnapshot.sevenDay}%`,
      inline: true,
    });
  }
  embed.addFields({ name: "Last active", value: relativeTime(entry.lastActiveAt), inline: true });
  return embed;
}

// /leaderboard — the group's top members by cost for the chosen period.
const leaderboard: Command = {
  data: addPeriodOption(
    new SlashCommandBuilder().setName("leaderboard").setDescription("Show the usage leaderboard for this server's ccclub group"),
  ),
  async execute(interaction, { ccclub, config }) {
    const period = periodOf(interaction, config.leaderboardPeriod);
    await interaction.deferReply();
    const data = await ccclub.getRankings(config.groupCode, period);
    const lines = data.rankings
      .slice(0, 10)
      .map(
        (e) =>
          `${medal(e.rank)} **${e.displayName}** — ${formatUSD(e.costUSD)} · ${formatTokens(e.totalTokens)} tok${e.plan ? ` · ${e.plan}` : ""}`,
      );
    const embed = new EmbedBuilder()
      .setTitle(`🏆 ${data.group.name} — ${PERIOD_LABELS[period]}`)
      .setColor(EMBED_COLOR)
      .setDescription(lines.join("\n") || "No usage recorded yet.")
      .setFooter({ text: `${data.group.memberCount} members · via ccclub` });
    await interaction.editReply({ embeds: [embed] });
  },
};

// /link — bind the caller's Discord account to a ccclub display name.
const link: Command = {
  data: new SlashCommandBuilder()
    .setName("link")
    .setDescription("Link your Discord account to your ccclub display name")
    .addStringOption((o) =>
      o.setName("name").setDescription("Your ccclub display name (as shown on the leaderboard)").setRequired(true),
    ) as SlashCommandBuilder,
  async execute(interaction, { ccclub, links, config }) {
    const name = interaction.options.getString("name", true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const data = await ccclub.getRankings(config.groupCode, "all-time");
    const match = data.rankings.find((e) => e.displayName.toLowerCase() === name.toLowerCase());
    if (!match) {
      await interaction.editReply(
        `No member named **${name}** in this group. Run \`npx ccclub join <code>\`, sync, then try again.`,
      );
      return;
    }
    links.set(interaction.user.id, { userId: match.userId, displayName: match.displayName });
    await interaction.editReply(`Linked <@${interaction.user.id}> → **${match.displayName}**.`);
  },
};

// /unlink — remove the caller's Discord ⇄ ccclub link.
const unlink: Command = {
  data: new SlashCommandBuilder()
    .setName("unlink")
    .setDescription("Remove the link between your Discord account and ccclub"),
  async execute(interaction, { links }) {
    const removed = links.delete(interaction.user.id);
    await interaction.reply({
      content: removed ? "Your link has been removed." : "You weren't linked.",
      flags: MessageFlags.Ephemeral,
    });
  },
};

// /usage — show one member's usage (the caller, or a mentioned member).
const usage: Command = {
  data: addPeriodOption(
    new SlashCommandBuilder().setName("usage").setDescription("Show one member's Claude Code usage"),
  ).addUserOption((o) => o.setName("member").setDescription("Whose usage to show (default: you)")) as SlashCommandBuilder,
  async execute(interaction, { ccclub, links, config }) {
    const target = interaction.options.getUser("member") ?? interaction.user;
    const linkRec = links.get(target.id);
    if (!linkRec) {
      const who = target.id === interaction.user.id ? "You are" : `<@${target.id}> is`;
      await interaction.reply({
        content: `${who} not linked yet. Use \`/link <ccclub name>\` first.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const period = periodOf(interaction);
    await interaction.deferReply();
    const data = await ccclub.getRankings(config.groupCode, period);
    const entry = data.rankings.find((e) => e.userId === linkRec.userId);
    if (!entry) {
      await interaction.editReply(`No usage for **${linkRec.displayName}** in ${PERIOD_LABELS[period].toLowerCase()}.`);
      return;
    }
    await interaction.editReply({ embeds: [usageEmbed(entry, period, data.group.memberCount)] });
  },
};

// Builds the aggregate embed for /report (whole-server or role totals).
function totalsEmbed(title: string, entries: RankingEntry[], period: RankingPeriod, subtitle?: string): EmbedBuilder {
  const { totalCostUSD, totalTokens, count, topSpender: top } = aggregate(entries);
  const embed = new EmbedBuilder()
    .setTitle(title)
    .setColor(EMBED_COLOR)
    .addFields(
      { name: `Total cost (${PERIOD_LABELS[period]})`, value: formatUSD(totalCostUSD), inline: true },
      { name: "Total tokens", value: formatTokens(totalTokens), inline: true },
      { name: "Members counted", value: String(count), inline: true },
    )
    .setFooter({ text: "via ccclub" });
  if (subtitle) embed.setDescription(subtitle);
  if (top) embed.addFields({ name: "Top spender", value: `${top.displayName} — ${formatUSD(top.costUSD)}`, inline: false });
  return embed;
}

// /report server|role — aggregate usage across the whole group or a role's linked members.
const report: Command = {
  data: new SlashCommandBuilder()
    .setName("report")
    .setDescription("Aggregate usage across the whole server or a role")
    .addSubcommand((s) => {
      s.setName("server").setDescription("Whole-server usage totals");
      s.addStringOption((o) =>
        o
          .setName("period")
          .setDescription("Time window (default: all time)")
          .addChoices(
            { name: "Today", value: "daily" },
            { name: "Yesterday", value: "yesterday" },
            { name: "This week", value: "weekly" },
            { name: "This month", value: "monthly" },
            { name: "All time", value: "all-time" },
          ),
      );
      return s;
    })
    .addSubcommand((s) => {
      s.setName("role").setDescription("Usage totals for linked members of a role");
      s.addRoleOption((o) => o.setName("role").setDescription("The role to report on").setRequired(true));
      s.addStringOption((o) =>
        o
          .setName("period")
          .setDescription("Time window (default: all time)")
          .addChoices(
            { name: "Today", value: "daily" },
            { name: "Yesterday", value: "yesterday" },
            { name: "This week", value: "weekly" },
            { name: "This month", value: "monthly" },
            { name: "All time", value: "all-time" },
          ),
      );
      return s;
    }),
  async execute(interaction, { ccclub, links, config }) {
    const period = periodOf(interaction);
    const scope = interaction.options.getSubcommand();

    if (scope === "server") {
      await interaction.deferReply();
      const data = await ccclub.getRankings(config.groupCode, period);
      await interaction.editReply({
        embeds: [totalsEmbed(`${data.group.name} — server report`, data.rankings, period)],
      });
      return;
    }

    // scope === "role"
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({ content: "Role reports only work inside a server.", flags: MessageFlags.Ephemeral });
      return;
    }
    const role = interaction.options.getRole("role", true);
    await interaction.deferReply();
    try {
      await interaction.guild.members.fetch();
    } catch {
      await interaction.editReply(
        "Couldn't read server members. Enable the **Server Members Intent** for this bot in the Discord Developer Portal.",
      );
      return;
    }
    const guildRole = interaction.guild.roles.cache.get(role.id);
    const roleMemberIds = guildRole ? [...guildRole.members.keys()] : [];
    const linkedUserIds = new Set<string>();
    for (const id of roleMemberIds) {
      const rec = links.get(id);
      if (rec) linkedUserIds.add(rec.userId);
    }
    const data = await ccclub.getRankings(config.groupCode, period);
    const entries = data.rankings.filter((e) => linkedUserIds.has(e.userId));
    const subtitle = `${entries.length} of ${roleMemberIds.length} members in <@&${role.id}> are linked & have usage.`;
    await interaction.editReply({
      embeds: [totalsEmbed(`${role.name} — role report`, entries, period, subtitle)],
    });
  },
};

// /club — show this server's ccclub group, with the join code hidden behind a spoiler.
const club: Command = {
  data: new SlashCommandBuilder()
    .setName("club")
    .setDescription("Show this server's ccclub group and its join code (spoiler-hidden)"),
  async execute(interaction, { ccclub, config }) {
    await interaction.deferReply();
    // Resolve the friendly group name; fall back to the raw code if the API is unreachable.
    let groupName = config.groupCode;
    try {
      groupName = (await ccclub.getRankings(config.groupCode, "all-time")).group.name;
    } catch {
      /* keep the code as the name */
    }
    const embed = new EmbedBuilder()
      .setTitle(`🔑 ${groupName}`)
      .setColor(EMBED_COLOR)
      .setDescription(
        `Club ID: ||${config.groupCode}||\n\nJoin with \`npx ccclub join <id>\`, then \`/link <name>\` here.`,
      )
      .setFooter({ text: "via ccclub" });
    await interaction.editReply({ embeds: [embed] });
  },
};

export const commands: Command[] = [leaderboard, club, link, unlink, usage, report];
