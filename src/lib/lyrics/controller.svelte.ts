// Finds lyrics for whatever is playing and keeps the answer for the UI.
import { settings } from '../settings.svelte.ts';
import { deleteCached, getCached, putCached, trackKey } from './cache.ts';
import { proxyTransport } from './http.ts';
import { PROVIDERS } from './providers.ts';
import { resolve, type Resolution } from './resolve.ts';
import { localStore } from './store.ts';
import type { Result, Track } from './types.ts';

const PROXY_URL = import.meta.env.VITE_PROXY_URL || new URL('api/proxy', location.href).href;
const transport = proxyTransport(PROXY_URL);

export type LyricsPhase = 'idle' | 'loading' | 'done';

export class LyricsController {
  phase = $state<LyricsPhase>('idle');
  result = $state<Result | null>(null);
  attempts = $state<Result[]>([]);
  /** Providers that have answered during the current search. */
  progress = $state<string[]>([]);
  #key: string | null = null;
  #abort: AbortController | null = null;
  spotifyUser: string | undefined;

  /** Look up lyrics for `track`, unless it's the one already shown. */
  async load(track: Track | null, force = false) {
    const key = track ? trackKey(track) : null;
    if (!force && key === this.#key) return;
    this.#abort?.abort();
    this.#key = key;
    this.result = null;
    this.attempts = [];
    this.progress = [];
    if (!track || !key) {
      this.phase = 'idle';
      return;
    }
    this.phase = 'loading';
    if (!force) {
      const cached = await getCached(key);
      if (this.#key !== key) return;
      if (cached && (cached.pinned || cached.signature === settings.signature)) {
        this.result = cached.result;
        this.phase = 'done';
        return;
      }
    }
    await this.#run(track, key, settings.providers, false);
  }

  /** Search again, ignoring the cache; with `providerId`, only that source, and remember the choice. */
  async retry(track: Track | null, providerId?: string) {
    if (!track) return;
    const key = trackKey(track);
    if (!providerId) {
      await deleteCached(key);
      return this.load(track, true);
    }
    this.#abort?.abort();
    this.#key = key;
    this.phase = 'loading';
    this.result = null;
    this.progress = [];
    await this.#run(track, key, PROVIDERS.filter((p) => p.id === providerId), true);
  }

  async #run(track: Track, key: string, providers: typeof PROVIDERS, pinned: boolean) {
    const abort = (this.#abort = new AbortController());
    let res: Resolution;
    try {
      res = await resolve(track, {
        providers,
        configOf: (id) => settings.configOf(id),
        storeOf: (id) => localStore(id),
        transport,
        preferred: settings.data.preferred,
        translations: settings.wantsTranslations,
        spotifyUser: this.spotifyUser,
        signal: abort.signal,
        onResult: (r) => {
          if (this.#key === key) this.progress = [...this.progress, r.source];
        },
      });
    } catch {
      return; // superseded by another track
    }
    if (this.#key !== key || abort.signal.aborted) return;
    this.result = res.result;
    this.attempts = res.attempts;
    this.phase = 'done';
    void putCached(key, { result: res.result, signature: settings.signature, pinned, at: Date.now() });
  }
}
