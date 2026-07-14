import {
  ApplicationCommandOptionType,
  type APIActionRowComponent,
  type APIApplicationCommandInteraction,
  type APIApplicationCommandInteractionDataOption,
  type APIChatInputApplicationCommandInteractionData,
  type APIComponentInMessageActionRow,
  type APIEmbed,
  type APIMessageComponentInteraction,
} from "discord-api-types/v10";

// The final message a command produces. The Worker ACK-defers, then edits the
// reply with this payload — so handlers never touch the live interaction.
export interface ReplyPayload {
  content?: string;
  embeds?: APIEmbed[];
  components?: APIActionRowComponent<APIComponentInMessageActionRow>[];
}

// Transport-agnostic view over a raw slash-command interaction. Mirrors the
// subset of discord.js's `interaction.options.*` the handlers actually use, so
// command bodies stay close to their gateway originals.
export class CommandInput {
  readonly userId: string;
  readonly guildId: string | undefined;
  private readonly data: APIChatInputApplicationCommandInteractionData;
  private readonly opts: APIApplicationCommandInteractionDataOption[];
  private readonly subcommand: string | undefined;

  constructor(interaction: APIApplicationCommandInteraction) {
    this.data = interaction.data as APIChatInputApplicationCommandInteractionData;
    // In a guild the invoking user is on `member.user`; in a DM it's on `user`.
    this.userId = interaction.member?.user.id ?? interaction.user!.id;
    this.guildId = interaction.guild_id;

    const top = this.data.options ?? [];
    const sub = top.find((o) => o.type === ApplicationCommandOptionType.Subcommand);
    if (sub && sub.type === ApplicationCommandOptionType.Subcommand) {
      this.subcommand = sub.name;
      this.opts = sub.options ?? [];
    } else {
      this.opts = top;
    }
  }

  getSubcommand(): string | undefined {
    return this.subcommand;
  }

  getString(name: string): string | undefined {
    const o = this.opts.find((o) => o.name === name);
    return o?.type === ApplicationCommandOptionType.String ? o.value : undefined;
  }

  getUser(name: string): { id: string } | undefined {
    const o = this.opts.find((o) => o.name === name);
    return o?.type === ApplicationCommandOptionType.User ? { id: o.value } : undefined;
  }

  getRole(name: string): { id: string; name: string } | undefined {
    const o = this.opts.find((o) => o.name === name);
    if (o?.type !== ApplicationCommandOptionType.Role) return undefined;
    const resolved = this.data.resolved?.roles?.[o.value];
    return { id: o.value, name: resolved?.name ?? "role" };
  }
}

// Transport-agnostic view over a raw button-click (MessageComponent)
// interaction. Mirrors CommandInput's role, exposing only the `custom_id` and
// invoking user the handlers need to route and act on a click.
export class ComponentInput {
  readonly customId: string;
  readonly userId: string;

  constructor(interaction: APIMessageComponentInteraction) {
    this.customId = interaction.data.custom_id;
    // In a guild the invoking user is on `member.user`; in a DM it's on `user`.
    this.userId = interaction.member?.user.id ?? interaction.user!.id;
  }
}
