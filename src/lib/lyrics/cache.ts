// Found lyrics, kept in the Cache Storage API so a track opens instantly the
// next time and providers aren't asked again. Only results worth keeping are
// stored: never a failure, so a temporary outage is retried next time.
import type { Result, Track } from './types.ts';

// v2: results carry line translations. Older caches are dropped on first use.
const PREFIX = 'verse-lyrics-';
const NAME = `${PREFIX}v2`;
const MAX_ENTRIES = 400;

export const trackKey = (t: Track) => t.spotifyUri ?? `${t.title}|${t.artists.join(',')}|${t.durationMs ?? ''}`;
const url = (key: string) => `https://cache.verse.invalid/${encodeURIComponent(key)}`;
let pruned: Promise<unknown> | null = null;
const available = () => {
  if (typeof caches === 'undefined') return false;
  pruned ??= caches
    .keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== NAME).map((k) => caches.delete(k))))
    .catch(() => undefined);
  return true;
};

export interface Cached {
  result: Result;
  /** The settings signature it was found with; `pinned` when the user chose the source. */
  signature: string;
  pinned?: boolean;
  at: number;
}

export async function getCached(key: string): Promise<Cached | null> {
  if (!available()) return null;
  try {
    const res = await (await caches.open(NAME)).match(url(key));
    return res ? ((await res.json()) as Cached) : null;
  } catch {
    return null;
  }
}

export async function putCached(key: string, value: Cached) {
  const r = value.result.status;
  if (!available() || !['word', 'line', 'plain', 'instrumental'].includes(r)) return;
  try {
    const cache = await caches.open(NAME);
    await cache.put(url(key), new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } }));
    const keys = await cache.keys();
    // Oldest first: Cache Storage keeps insertion order.
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(old);
  } catch {
    // Storage full or unavailable: caching is only an optimisation.
  }
}

export async function deleteCached(key: string) {
  if (available()) await (await caches.open(NAME)).delete(url(key)).catch(() => false);
}

export async function clearCache() {
  if (available()) await caches.delete(NAME);
}
