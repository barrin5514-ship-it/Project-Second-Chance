/**
 * Node's experimental global storage shadows jsdom's localStorage in this
 * environment, so tests install a per-test in-memory double (the same pattern
 * as the shell and voice tests).
 */
export interface MemoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
}

export function installMemoryStorage(options: { failWrites?: boolean } = {}): MemoryStorage {
  const store = new Map<string, string>();
  const storage: MemoryStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      if (options.failWrites === true) throw new Error('storage unavailable');
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  return storage;
}
