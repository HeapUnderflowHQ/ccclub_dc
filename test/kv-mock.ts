// A minimal in-memory KVNamespace for tests: enough of get/put/delete/list for
// the link stores, plus a `puts` log (key/value/options) so tests can assert
// write options like the pending-link TTL.
export interface MockKV extends KVNamespace {
  puts: { key: string; value: string; options?: unknown }[];
}

// Builds a fresh, empty MockKV backed by a Map.
export function makeKV(): MockKV {
  const store = new Map<string, string>();
  const puts: MockKV["puts"] = [];
  const kv = {
    async get(key: string, type?: unknown) {
      const value = store.get(key);
      if (value === undefined) return null;
      return type === "json" ? JSON.parse(value) : value;
    },
    async put(key: string, value: string, options?: unknown) {
      puts.push({ key, value, options });
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list(opts?: { prefix?: string }) {
      const prefix = opts?.prefix ?? "";
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true, cacheStatus: null };
    },
    puts,
  };
  return kv as unknown as MockKV;
}
