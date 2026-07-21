import { ActionRowBuilder, ButtonBuilder, EmbedBuilder, SlashCommandBuilder } from "@discordjs/builders";
import {
  ButtonStyle,
  type APIActionRowComponent,
  type APIComponentInMessageActionRow,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord-api-types/v10";
import { REST } from "@discordjs/rest";
import { API } from "@discordjs/core/http-only";
import type { Config } from "./config";
import { CcclubClient, type RankingEntry, type RankingPeriod } from "./ccclub";
import { LinkStore, userIds, type LinkMember } from "./links";
import { PendingLinkStore } from "./pending-links";
import { CommandInput, type ReplyPayload } from "./interactions";
import { formatTokens, formatUSD, medal, relativeTime } from "./format";
import { aggregate } from "./aggregate";
import { mergeByDisplayName } from "./merge";

export interface BotContext {
  config: Config;
  ccclub: CcclubClient;
  links: LinkStore;
  pending: PendingLinkStore;
}

export interface Command {
  data: { name: string; toJSON(): RESTPostAPIChatInputApplicationCommandsJSONBody };
  // Whether the deferred reply is ephemeral (only the caller sees it).
  ephemeral?: boolean;
  // Produces the final message; the Worker ACK-defers then edits with this.
  run: (input: CommandInput, ctx: BotContext) => Promise<ReplyPayload>;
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
function periodOf(input: CommandInput, fallback: RankingPeriod = "all-time"): RankingPeriod {
  return (input.getString("period") as RankingPeriod | undefined) ?? fallback;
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
  async run(input, { ccclub, config }) {
    const period = periodOf(input, config.leaderboardPeriod);
    const data = await ccclub.getRankings(config.groupCode, period);
    // Fold duplicate display names into one row before ranking/slicing.
    const lines = mergeByDisplayName(data.rankings)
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
    return { embeds: [embed.toJSON()] };
  },
};

// Builds the confirm/cancel button row shared by the disambiguation and
// overwrite prompts. The pending token rides in each custom_id so the button
// click (a separate interaction) can find the stashed candidates again.
function confirmRow(token: string, confirmLabel: string): APIActionRowComponent<APIComponentInMessageActionRow>[] {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`link_confirm:${token}`).setLabel(confirmLabel).setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`link_cancel:${token}`).setLabel("Cancel").setStyle(ButtonStyle.Secondary),
  );
  return [row.toJSON()];
}

// /link — bind the caller's Discord account to one or more ccclub identities.
// ccclub display names aren't unique, so a name may match several members; when
// it does (or would overwrite an existing link) we confirm before writing.
const link: Command = {
  data: new SlashCommandBuilder()
    .setName("link")
    .setDescription("Link your Discord account to your ccclub display name")
    .addStringOption((o) =>
      o.setName("name").setDescription("Your ccclub display name (as shown on the leaderboard)").setRequired(true),
    ) as SlashCommandBuilder,
  ephemeral: true,
  async run(input, { ccclub, links, pending, config }) {
    const name = input.getString("name") ?? "";
    const data = await ccclub.getRankings(config.groupCode, "all-time");
    const matches = data.rankings.filter((e) => e.displayName.toLowerCase() === name.toLowerCase());
    if (matches.length === 0) {
      return {
        content: `No member named **${name}** in this group. Run \`npx ccclub join <code>\`, sync, then try again.`,
      };
    }
    const members: LinkMember[] = matches.map((e) => ({ userId: e.userId, displayName: e.displayName }));

    if (matches.length === 1) {
      const existing = await links.get(input.userId);
      // Already linked to this exact identity: no-op — don't rewrite (which would
      // silently drop any *other* identities on a multi-identity link).
      if (existing && userIds(existing).includes(members[0]!.userId)) {
        return { content: `You're already linked to **${members[0]!.displayName}**.` };
      }
      // Linked to a different identity: confirm before replacing it.
      if (existing) {
        const token = await pending.create(input.userId, members);
        const current = existing.members.map((m) => m.displayName).join(", ");
        return {
          content: `You're already linked to **${current}**. Replace with **${members[0]!.displayName}**?`,
          components: confirmRow(token, "Confirm"),
        };
      }
      await links.set(input.userId, { v: 2, members });
      return { content: `Linked <@${input.userId}> → **${members[0]!.displayName}**.` };
    }

    // N ≥ 2 matches — list them and let the caller link all or cancel.
    const token = await pending.create(input.userId, members);
    const embed = new EmbedBuilder()
      .setTitle(`Multiple members named "${name}"`)
      .setColor(EMBED_COLOR)
      .setDescription(matches.map((e) => `**${e.displayName}** — rank #${e.rank}, ${formatUSD(e.costUSD)}`).join("\n"))
      .setFooter({ text: "Link all of them, or cancel." });
    return { embeds: [embed.toJSON()], components: confirmRow(token, "Link all") };
  },
};

// Resolves a confirm/cancel button click for the /link flow. Pure over its
// stores so the Worker can stay a thin adapter: it parses the custom_id, checks
// the clicker owns the pending record, applies or discards the link, and returns
// the message the Worker should edit in (with `components: []` to drop buttons).
export async function handleLinkComponent(
  customId: string,
  callerId: string,
  ctx: { links: LinkStore; pending: PendingLinkStore },
): Promise<ReplyPayload> {
  const sep = customId.indexOf(":");
  const action = customId.slice(0, sep);
  const token = customId.slice(sep + 1);

  const record = await ctx.pending.get(token);
  if (!record) {
    return { content: "Link request expired, re-run `/link`.", components: [] };
  }
  // Buttons are ephemeral, but validate ownership defensively — never resolve
  // someone else's pending link, and leave it intact for the real caller.
  if (record.discordId !== callerId) {
    return { content: "This confirmation isn't yours." };
  }
  if (action === "link_cancel") {
    await ctx.pending.delete(token);
    return { content: "Link cancelled.", components: [] };
  }
  await ctx.links.set(record.discordId, { v: 2, members: record.members });
  await ctx.pending.delete(token);
  const names = record.members.map((m) => m.displayName).join(", ");
  return { content: `Linked <@${record.discordId}> → **${names}**.`, components: [] };
}

// /unlink — remove the caller's Discord ⇄ ccclub link.
const unlink: Command = {
  data: new SlashCommandBuilder()
    .setName("unlink")
    .setDescription("Remove the link between your Discord account and ccclub"),
  ephemeral: true,
  async run(input, { links }) {
    const removed = await links.delete(input.userId);
    return { content: removed ? "Your link has been removed." : "You weren't linked." };
  },
};

// /usage — show one member's usage (the caller, or a mentioned member).
const usage: Command = {
  data: addPeriodOption(
    new SlashCommandBuilder().setName("usage").setDescription("Show one member's Claude Code usage"),
  ).addUserOption((o) => o.setName("member").setDescription("Whose usage to show (default: you)")) as SlashCommandBuilder,
  async run(input, { ccclub, links, config }) {
    const target = input.getUser("member") ?? { id: input.userId };
    const linkRec = await links.get(target.id);
    if (!linkRec) {
      const who = target.id === input.userId ? "You are" : `<@${target.id}> is`;
      return { content: `${who} not linked yet. Use \`/link <ccclub name>\` first.` };
    }
    const period = periodOf(input);
    const data = await ccclub.getRankings(config.groupCode, period);
    const ids = new Set(userIds(linkRec));
    const entries = data.rankings.filter((e) => ids.has(e.userId));
    if (entries.length === 0) {
      const names = linkRec.members.map((m) => m.displayName).join(", ");
      return { content: `No usage for **${names}** in ${PERIOD_LABELS[period].toLowerCase()}.` };
    }
    // A single identity keeps the rich per-member embed; several identities
    // (an ambiguous name linked to all its members) collapse to one field each.
    if (entries.length === 1) {
      return { embeds: [usageEmbed(entries[0]!, period, data.group.memberCount).toJSON()] };
    }
    const embed = new EmbedBuilder()
      .setTitle(`${entries.length} linked identities — ${PERIOD_LABELS[period]}`)
      .setColor(EMBED_COLOR)
      .setFooter({ text: "via ccclub" });
    for (const e of entries) {
      embed.addFields({
        name: e.displayName,
        value: `Rank #${e.rank} · ${formatUSD(e.costUSD)} · ${formatTokens(e.totalTokens)} tok`,
        inline: false,
      });
    }
    return { embeds: [embed.toJSON()] };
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

// Lists the user ids of a role's members via REST (no gateway / member cache).
// Paginates in pages of 1000; needs the Server Members privileged intent enabled.
async function fetchRoleMemberIds(botToken: string, guildId: string, roleId: string): Promise<string[]> {
  const api = new API(new REST({ version: "10" }).setToken(botToken));
  const ids: string[] = [];
  let after: string | undefined;
  for (;;) {
    const members = await api.guilds.getMembers(guildId, { limit: 1000, after });
    if (members.length === 0) break;
    for (const m of members) {
      if (m.user && m.roles.includes(roleId)) ids.push(m.user.id);
    }
    if (members.length < 1000) break;
    after = members[members.length - 1]!.user!.id;
  }
  return ids;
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
  async run(input, { ccclub, links, config }) {
    const period = periodOf(input);
    const scope = input.getSubcommand();

    if (scope === "server") {
      const data = await ccclub.getRankings(config.groupCode, period);
      return { embeds: [totalsEmbed(`${data.group.name} — server report`, data.rankings, period).toJSON()] };
    }

    // scope === "role"
    const role = input.getRole("role");
    if (!input.guildId || !role) {
      return { content: "Role reports only work inside a server." };
    }
    let roleMemberIds: string[];
    try {
      roleMemberIds = await fetchRoleMemberIds(config.botToken, input.guildId, role.id);
    } catch {
      return {
        content:
          "Couldn't read server members. Enable the **Server Members Intent** for this bot in the Discord Developer Portal.",
      };
    }
    const linkedUserIds = new Set<string>();
    for (const id of roleMemberIds) {
      const rec = await links.get(id);
      if (rec) for (const uid of userIds(rec)) linkedUserIds.add(uid);
    }
    const data = await ccclub.getRankings(config.groupCode, period);
    const entries = data.rankings.filter((e) => linkedUserIds.has(e.userId));
    const subtitle = `${entries.length} of ${roleMemberIds.length} members in <@&${role.id}> are linked & have usage.`;
    return { embeds: [totalsEmbed(`${role.name} — role report`, entries, period, subtitle).toJSON()] };
  },
};

// /club — show this server's ccclub group, with the join code hidden behind a spoiler.
const club: Command = {
  data: new SlashCommandBuilder()
    .setName("club")
    .setDescription("Show this server's ccclub group and its join code (spoiler-hidden)"),
  async run(_input, { ccclub, config }) {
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
    return { embeds: [embed.toJSON()] };
  },
};

export const commands: Command[] = [leaderboard, club, link, unlink, usage, report];
