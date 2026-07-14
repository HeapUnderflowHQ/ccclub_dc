import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// Maps a Discord user to a ccclub identity. ccclub identity is a self-chosen
// displayName, so this link is self-asserted — fine for a thin/fun bot. We store
// userId (stable) alongside the displayName it resolved from at link time.
export interface Link {
  userId: string;
  displayName: string;
}

export class LinkStore {
  private data: Record<string, Link> = {};

  // Loads existing links from disk; starts empty if the file is missing or unreadable.
  constructor(private readonly path: string) {
    if (existsSync(path)) {
      try {
        this.data = JSON.parse(readFileSync(path, "utf8")) as Record<string, Link>;
      } catch {
        this.data = {};
      }
    }
  }

  // Returns the ccclub identity linked to a Discord user, if any.
  get(discordId: string): Link | undefined {
    return this.data[discordId];
  }

  // Reverse lookup: finds which Discord user is linked to a ccclub userId.
  discordIdFor(userId: string): string | undefined {
    return Object.keys(this.data).find((id) => this.data[id]?.userId === userId);
  }

  // Links a Discord user to a ccclub identity and persists the change.
  set(discordId: string, link: Link): void {
    this.data[discordId] = link;
    this.save();
  }

  // Removes a user's link; returns whether one existed.
  delete(discordId: string): boolean {
    if (!(discordId in this.data)) return false;
    delete this.data[discordId];
    this.save();
    return true;
  }

  // Writes the link map to disk, creating parent directories as needed.
  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.data, null, 2));
  }
}
