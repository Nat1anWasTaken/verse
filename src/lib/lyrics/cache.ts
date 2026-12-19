// Found lyrics, kept in the Cache Storage API so a track opens instantly the
// next time and providers aren't asked again. Only results worth keeping are
// stored: never a failure, so a temporary outage is retried next time.
import type { Result, Track } from './types.ts';

const NAME = 'verse-lyrics-v1';
const MAX_ENTRIES = 400;

export const trackKey = (t: Track) => t.spotifyUri ?? `${t.title}|${t.artists.join(',')}|${t.durationMs ?? ''}`;
const url = (key: string) => `https://cache.verse.invalid/${encodeURIComponent(key)}`;
const available = () => typeof caches !== 'undefined';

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
