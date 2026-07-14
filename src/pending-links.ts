import type { LinkMember } from "./links";

// A confirmation awaiting a button click. When `/link` matches several
// leaderboard members sharing a display name, we stash the candidates here and
// hand the caller a token to embed in the confirm/cancel button custom_id.
export interface PendingLink {
  discordId: string;
  members: LinkMember[];
}

// Short TTL: the button click is a separate interaction arriving seconds later,
// so entries only need to outlive that gap. KV expires them automatically.
export const PENDING_TTL_SECONDS = 900; // 15 minutes

// One KV entry per pending confirmation, keyed `linkpending:<token>`.
const PREFIX = "linkpending:";

export class PendingLinkStore {
  constructor(private readonly kv: KVNamespace) {}

  // Persists a pending confirmation and returns a fresh opaque token.
  async create(discordId: string, members: LinkMember[]): Promise<string> {
    const token = crypto.randomUUID();
    const pending: PendingLink = { discordId, members };
    await this.kv.put(PREFIX + token, JSON.stringify(pending), {
      expirationTtl: PENDING_TTL_SECONDS,
    });
    return token;
  }

  // Returns the pending confirmation for a token, or undefined if unknown/expired.
  async get(token: string): Promise<PendingLink | undefined> {
    return (await this.kv.get<PendingLink>(PREFIX + token, "json")) ?? undefined;
  }

  // Removes a pending confirmation once it's been resolved.
  async delete(token: string): Promise<void> {
    await this.kv.delete(PREFIX + token);
  }
}
