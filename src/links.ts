// Maps a Discord user to a ccclub identity. ccclub identity is a self-chosen
// displayName, so this link is self-asserted — fine for a thin/fun bot. We store
// userId (stable) alongside the displayName it resolved from at link time.
export interface Link {
  userId: string;
  displayName: string;
}

// One KV entry per user, keyed `link:<discordId>`. Per-key (rather than a single
// blob) keeps get/set/delete race-free; reverse lookup scans the prefix.
const PREFIX = "link:";

export class LinkStore {
  constructor(private readonly kv: KVNamespace) {}

  // Returns the ccclub identity linked to a Discord user, if any.
  async get(discordId: string): Promise<Link | undefined> {
    return (await this.kv.get<Link>(PREFIX + discordId, "json")) ?? undefined;
  }

  // Reverse lookup: finds which Discord user is linked to a ccclub userId.
  async discordIdFor(userId: string): Promise<string | undefined> {
    let cursor: string | undefined;
    for (;;) {
      const res = await this.kv.list({ prefix: PREFIX, cursor });
      for (const key of res.keys) {
        const link = await this.kv.get<Link>(key.name, "json");
        if (link?.userId === userId) return key.name.slice(PREFIX.length);
      }
      if (res.list_complete) return undefined;
      cursor = res.cursor;
    }
  }

  // Links a Discord user to a ccclub identity and persists the change.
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
