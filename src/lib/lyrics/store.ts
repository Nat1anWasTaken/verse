import type { Store } from './types.ts';

/** Per-provider persistent storage in localStorage (tokens and the like). */
export function localStore(namespace: string): Store {
  const k = (key: string) => `verse.provider.${namespace}.${key}`;
  return {
    get<T>(key: string): T | undefined {
      try {
        const v = localStorage.getItem(k(key));
        return v == null ? undefined : (JSON.parse(v) as T);
      } catch {
        return undefined;
      }
    },
    set: (key, value) => localStorage.setItem(k(key), JSON.stringify(value)),
    delete: (key) => localStorage.removeItem(k(key)),
  };
}

/** In-memory storage, for Node and tests. */
export function memoryStore(): Store {
  const m = new Map<string, unknown>();
  return {
    get: <T>(key: string) => m.get(key) as T | undefined,
    set: (key, value) => void m.set(key, value),
    delete: (key) => void m.delete(key),
  };
}
