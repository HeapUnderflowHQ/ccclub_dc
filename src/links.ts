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

  constructor(private readonly path: string) {
    if (existsSync(path)) {
      try {
        this.data = JSON.parse(readFileSync(path, "utf8")) as Record<string, Link>;
      } catch {
        this.data = {};
      }
    }
  }

  get(discordId: string): Link | undefined {
    return this.data[discordId];
  }

  discordIdFor(userId: string): string | undefined {
    return Object.keys(this.data).find((id) => this.data[id]?.userId === userId);
  }

  set(discordId: string, link: Link): void {
    this.data[discordId] = link;
    this.save();
  }

  delete(discordId: string): boolean {
    if (!(discordId in this.data)) return false;
    delete this.data[discordId];
    this.save();
    return true;
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.data, null, 2));
  }
}
