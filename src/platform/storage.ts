/** A tiny key/value store, so game state can be saved in the browser and faked in tests. */
export interface KeyValueStore {
  read<T>(key: string, fallback: T): T;
  write(key: string, value: unknown): void;
}

/** localStorage, but never throwing: private browsing or full storage just means nothing is saved. */
export const browserStore: KeyValueStore = {
  read<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* saving is optional */
    }
  },
};

/** In-memory store for tests. */
export function memoryStore(initial: Record<string, unknown> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    read<T>(key: string, fallback: T): T {
      const raw = data.get(key);
      return raw === undefined ? fallback : (JSON.parse(raw) as T);
    },
    write(key: string, value: unknown): void {
      data.set(key, JSON.stringify(value));
    },
  };
}
