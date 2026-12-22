import type { Lyrics } from 'synced-lyrics';
import type { Http } from './http.ts';
import type { SearchResult } from './lyricify/models/index.ts';

export type { Lyrics };

/** The recording we want lyrics for. All durations are milliseconds. */
export interface Track {
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
  isrc?: string;
  spotifyId?: string;
  spotifyUri?: string;
  isLocal?: boolean;
  appleCatalogId?: string;
}

/** How well lyrics are timed, best first. */
export type Sync = 'word' | 'line' | 'plain';

export type Status =
  | Sync
  | 'instrumental'
  | 'no_match'
  | 'unavailable'
  | 'auth_required'
  | 'rate_limited'
  | 'transport_error'
  | 'parse_error';

/**
 * What a provider returns for a track. `lyrics` (seconds, the `synced-lyrics`
 * model or raw TTML/LRC it can parse) is set for `word` and `line`, `text`
 * for `plain`.
 */
export interface Result {
  source: string;
  status: Status;
  id?: string;
  lyrics?: Lyrics | string;
  text?: string;
  /** How sure we are this is the right recording: a Lyricify `MatchType` (100 = perfect). */
  match?: number;
  /** Trusted to be the right recording although `match` is below a strong one (see trust.ts). */
  trusted?: boolean;
  /** Who supplied the lyrics, when the service says (e.g. Spotify's "Musixmatch"). */
  attribution?: string;
  message?: string;
}

/** Persistent per-provider storage for tokens and the like. */
export interface Store {
  get<T = unknown>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  delete(key: string): void;
}

export interface Context {
  http: Http;
  signal: AbortSignal;
  /** Values of the provider's `settings` fields, as the user entered them. */
  config: Record<string, string>;
  store: Store;
  /** The Spotify account's user id, when playing from Spotify. */
  spotifyUser?: string;
}

/** A user-editable value a provider needs, e.g. a cookie or token. */
export interface SettingField {
  key: string;
  label: string;
  help?: string;
  secret?: boolean;
  placeholder?: string;
}

/**
 * A lyrics source. Implement `lookup` when the provider can answer from IDs
 * the track already carries (Spotify ID, ISRC), and/or `search` + `fetch`
 * for the usual search-then-download flow. `search` ranks its hits (the
 * ported Lyricify searchers do); the resolver picks candidates, retries and
 * falls back.
 *
 * Throw `ProviderError` (or let `Http` throw it) for failures; the resolver
 * turns them into `Result`s.
 */
export interface Provider {
  id: string;
  name: string;
  description?: string;
  /** Best timing this provider can deliver, for display only. */
  timing?: Sync;
  /** Whether it can send line translations (not every song has one), for display only. */
  translations?: boolean;
  settings?: SettingField[];
  /** False when required settings are missing; the provider is then skipped. */
  isConfigured?(config: Record<string, string>): boolean;
  /** Only run for some tracks (e.g. Spotify-only services). */
  appliesTo?(track: Track): boolean;
  lookup?(track: Track, ctx: Context): Promise<Result | null>;
  /** Search hits, best first, each with its Lyricify `matchType`. */
  search?(track: Track, ctx: Context): Promise<SearchResult[]>;
  fetch?(candidate: SearchResult, track: Track, ctx: Context): Promise<Result>;
}

export class ProviderError extends Error {
  status: Status;
  constructor(status: Status, message?: string) {
    super(message ?? status);
    this.status = status;
  }
}
