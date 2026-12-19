// What's playing on the user's Spotify account, polled from the Web API.
//
// Spotify reports a position only when asked, so between polls the position
// is extrapolated from the last sample: `anchor.progressMs` was the position
// at `anchor.at` (performance.now()), and it moves at 1× while playing. The
// lyrics and the progress bar run their own clocks and are re-synced from the
// anchor, so they move smoothly however slow the polls are.
import type { Track } from '../lyrics/types.ts';
import * as api from './api.ts';
import type { PlaybackState } from './api.ts';

export interface Anchor {
  progressMs: number;
  at: number;
  playing: boolean;
}

export interface NowPlaying {
  key: string;
  track: Track;
  coverUrl?: string;
  coverSmallUrl?: string;
  albumName: string;
}

const POLL_PLAYING = 1000;
const POLL_PAUSED = 2500;
const POLL_HIDDEN = 10_000;
const POLL_IDLE = 4000;
/** Wait after a 429 that carries no Retry-After header. */
const BACKOFF_DEFAULT = 5000;

function toNowPlaying(s: PlaybackState | null): NowPlaying | null {
  const item = s?.item;
  if (!item || s?.currently_playing_type !== 'track') return null;
  const images = [...(item.album?.images ?? [])].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return {
    key: item.uri,
    albumName: item.album?.name ?? '',
    coverUrl: images[0]?.url,
    coverSmallUrl: images[images.length - 1]?.url,
    track: {
      title: item.name,
      artists: item.artists.map((a) => a.name).filter(Boolean),
      album: item.album?.name,
      durationMs: item.duration_ms,
      isrc: item.external_ids?.isrc,
      spotifyId: item.id ?? undefined,
      spotifyUri: item.uri,
      isLocal: item.is_local,
    },
  };
}

export class Player {
  state = $state<PlaybackState | null>(null);
  nowPlaying = $state<NowPlaying | null>(null);
  anchor = $state<Anchor>({ progressMs: 0, at: 0, playing: false });
  error = $state<string | null>(null);
  loaded = $state(false);
  userId = $state<string | undefined>(undefined);
  /** Set by a command so a poll that started before it can't undo it. */
  #epoch = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running = false;
  /** After a 429, no poll goes out before this time (performance.now()). */
  #backoffUntil = 0;

  get durationMs() {
    return this.nowPlaying?.track.durationMs ?? 0;
  }

  /** Current position in ms, extrapolated from the last sample. */
  position(now = performance.now()): number {
    const a = this.anchor;
    const p = a.playing ? a.progressMs + (now - a.at) : a.progressMs;
    return Math.max(0, Math.min(p, this.durationMs || p));
  }

  start() {
    if (this.#running) return;
    this.#running = true;
    document.addEventListener('visibilitychange', this.#onVisibility);
    api
      .getMe()
      .then((me) => (this.userId = me?.id))
      .catch(() => {});
    void this.poll();
  }

  stop() {
    this.#running = false;
    clearTimeout(this.#timer);
    document.removeEventListener('visibilitychange', this.#onVisibility);
  }

  #onVisibility = () => {
    if (document.visibilityState === 'visible') void this.poll();
  };

  #schedule() {
    clearTimeout(this.#timer);
    if (!this.#running) return;
    let delay = document.visibilityState === 'hidden' ? POLL_HIDDEN : !this.nowPlaying ? POLL_IDLE : this.anchor.playing ? POLL_PLAYING : POLL_PAUSED;
    // Catch the track change right when the song ends.
    const remaining = this.durationMs - this.position();
    if (this.anchor.playing && remaining > 0 && remaining < delay) delay = remaining + 150;
    delay = Math.max(delay, this.#backoffUntil - performance.now());
    this.#timer = setTimeout(() => void this.poll(), delay);
  }

  async poll() {
    // Spotify asked us to wait (Retry-After): don't spend more requests until then.
    if (performance.now() < this.#backoffUntil) return this.#schedule();
    const epoch = this.#epoch;
    const sent = performance.now();
    try {
      const s = await api.getPlayback();
      const received = performance.now();
      if (epoch !== this.#epoch) return;
      this.error = null;
      this.#apply(s, sent + (received - sent) / 2);
    } catch (e) {
      this.#onError(e);
    } finally {
      this.loaded = true;
      this.#schedule();
    }
  }

  #apply(s: PlaybackState | null, at: number) {
    this.state = s;
    const np = toNowPlaying(s);
    if (np?.key !== this.nowPlaying?.key) this.nowPlaying = np;
    const progressMs = s?.progress_ms ?? 0;
    const playing = !!s?.is_playing && !!np;
    // Small differences are network jitter: keep the anchor so clocks don't twitch.
    const drift = Math.abs(this.position(at) - progressMs);
    if (playing !== this.anchor.playing || drift > 400 || !this.anchor.at) this.anchor = { progressMs, at, playing };
  }

  async #command(fn: () => Promise<unknown>, optimistic?: () => void) {
    this.#epoch++;
    optimistic?.();
    try {
      await fn();
      this.error = null;
    } catch (e) {
      this.#onError(e);
    }
    // Give Spotify a moment to apply the command, then read the real state.
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.poll(), 350);
  }

  #onError(e: unknown) {
    this.error = e instanceof Error ? e.message : String(e);
    if (e instanceof api.SpotifyError && e.status === 429) {
      const wait = e.retryAfter ? e.retryAfter * 1000 : BACKOFF_DEFAULT;
      this.#backoffUntil = Math.max(this.#backoffUntil, performance.now() + wait);
    }
  }

  toggle() {
    const playing = this.anchor.playing;
    return this.#command(
      () => (playing ? api.pause() : api.play()),
      () => (this.anchor = { progressMs: this.position(), at: performance.now(), playing: !playing }),
    );
  }

  next() {
    return this.#command(() => api.next());
  }

  previous() {
    return this.#command(() => api.previous());
  }

  seek(ms: number) {
    return this.#command(
      () => api.seek(ms),
      () => (this.anchor = { progressMs: ms, at: performance.now(), playing: this.anchor.playing }),
    );
  }

  transfer(deviceId: string) {
    return this.#command(() => api.transfer(deviceId, true));
  }
}
