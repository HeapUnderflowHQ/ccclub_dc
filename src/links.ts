// A single ccclub identity: a stable userId alongside the displayName it
// resolved from at link time. ccclub display names aren't unique, so one Discord
// user may bind several identities that share a name (see issue #2).
export interface LinkMember {
  userId: string;
  displayName: string;
}

// Maps a Discord user to one-or-more ccclub identities. Self-asserted — fine for
// a thin/fun bot. `v` is a schema version so older records migrate on read.
export interface Link {
  v: 2;
  members: LinkMember[];
}

// The pre-versioned on-disk shape: a bare single identity, no `v` field.
interface LegacyLink {
  userId: string;
  displayName: string;
}

// The userIds bound to a link, in member order.
export function userIds(link: Link): string[] {
  return link.members.map((m) => m.userId);
}

// Normalizes whatever a KV record holds into the current Link shape: a legacy
// single-identity record becomes a one-member v2 link; a v2 record passes through.
function migrate(record: Link | LegacyLink): Link {
  if ("members" in record) return record;
  return { v: 2, members: [{ userId: record.userId, displayName: record.displayName }] };
}

// One KV entry per user, keyed `link:<discordId>`. Per-key (rather than a single
// blob) keeps get/set/delete race-free; reverse lookup scans the prefix.
const PREFIX = "link:";

export class LinkStore {
  constructor(private readonly kv: KVNamespace) {}

  // Returns the ccclub identities linked to a Discord user, if any, migrating
  // legacy single-identity records to the current shape on the way out.
  async get(discordId: string): Promise<Link | undefined> {
    const record = await this.kv.get<Link | LegacyLink>(PREFIX + discordId, "json");
    return record ? migrate(record) : undefined;
  }

  // Reverse lookup: finds which Discord user has a link containing this userId.
  async discordIdFor(userId: string): Promise<string | undefined> {
    let cursor: string | undefined;
    for (;;) {
      const res = await this.kv.list({ prefix: PREFIX, cursor });
      for (const key of res.keys) {
        const record = await this.kv.get<Link | LegacyLink>(key.name, "json");
        if (record && userIds(migrate(record)).includes(userId)) {
          return key.name.slice(PREFIX.length);
        }
      }
      if (res.list_complete) return undefined;
      cursor = res.cursor;
    }
  }

  // Links a Discord user to their ccclub identities and persists the change.
  async set(discordId: string, link: Link): Promise<void> {
    await this.kv.put(PREFIX + discordId, JSON.stringify(link));
  }

  // Removes a user's link; returns whether one existed.
  async delete(discordId: string): Promise<boolean> {
    const key = PREFIX + discordId;
    const existed = (await this.kv.get(key)) !== null;
    if (existed) await this.kv.delete(key);
    return existed;
  }
}
