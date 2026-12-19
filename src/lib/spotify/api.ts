// The few Spotify Web API calls the player needs. Playback control needs Premium.
import { accessToken } from './auth.ts';

const BASE = 'https://api.spotify.com/v1';

export class SpotifyError extends Error {
  status: number;
  /** Machine-readable `error.reason`, e.g. NO_ACTIVE_DEVICE or QUOTA_EXCEEDED. */
  reason?: string;
  /** Seconds to wait before trying again, from the Retry-After header (429). */
  retryAfter?: number;
  constructor(status: number, message: string, reason?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
}

/** The body as JSON; `invalid` when there was a body but it couldn't be read as JSON. */
async function readJson(res: Response): Promise<{ json: any; invalid: boolean }> {
  let text: string;
  try {
    text = await res.text();
  } catch {
    return { json: null, invalid: true };
  }
  if (!text) return { json: null, invalid: false };
  try {
    return { json: JSON.parse(text), invalid: false };
  } catch {
    return { json: null, invalid: true };
  }
}

function errorMessage(status: number, reason: string | undefined, message: string | undefined, retryAfter: number | undefined) {
  switch (reason) {
    case 'PREMIUM_REQUIRED':
      return 'Playback control needs Spotify Premium.';
    case 'NO_ACTIVE_DEVICE':
      return 'No active device. Start playing on Spotify first.';
    case 'QUOTA_EXCEEDED':
      return `This app has used up its Spotify API quota${retryAfter ? `; try again in ${formatWait(retryAfter)}` : ''}.`;
  }
  if (status === 429) return 'Spotify is rate limiting; retrying shortly.';
  return message ?? `Spotify answered ${status}`;
}

function formatWait(s: number) {
  return s < 90 ? `${Math.ceil(s)} s` : s < 5400 ? `${Math.ceil(s / 60)} min` : `${Math.ceil(s / 3600)} h`;
}

async function call<T = unknown>(path: string, init: RequestInit = {}, retried = false): Promise<T | null> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${await accessToken(retried)}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401 && !retried) return call(path, init, true);
  // The player commands are documented to answer 204 with no body, but they
  // also answer 200 or 202, sometimes with a body that isn't JSON. Any 2xx
  // means the command was accepted, so only parse what is actually JSON.
  const { json, invalid } = res.status === 204 ? { json: null, invalid: false } : await readJson(res);
  // A read (GET) needs its answer: an unreadable one is not "nothing playing".
  if (res.ok && invalid && (init.method ?? 'GET') === 'GET')
    throw new SpotifyError(res.status, `Spotify sent an unreadable answer (${res.status})`);
  if (!res.ok) {
    const retryAfter = Number(res.headers.get('retry-after')) || undefined;
    const reason: string | undefined = json?.error?.reason;
    throw new SpotifyError(res.status, errorMessage(res.status, reason, json?.error?.message, retryAfter), reason, retryAfter);
  }
  return json as T;
}

export interface Image {
  url: string;
  width: number | null;
  height: number | null;
}

export interface SpotifyTrack {
  id: string | null;
  uri: string;
  name: string;
  duration_ms: number;
  is_local: boolean;
  external_ids?: { isrc?: string };
  artists: { name: string }[];
  album: { name: string; images: Image[]; artists?: { name: string }[] };
}

export interface Device {
  id: string | null;
  name: string;
  type: string;
  is_active: boolean;
  volume_percent: number | null;
}

export interface PlaybackState {
  is_playing: boolean;
  progress_ms: number | null;
  timestamp: number;
  currently_playing_type: 'track' | 'episode' | 'ad' | 'unknown';
  item: SpotifyTrack | null;
  device: Device;
  shuffle_state?: boolean;
  repeat_state?: 'off' | 'track' | 'context';
}

export const getPlayback = () => call<PlaybackState>('/me/player');
export const getMe = () => call<{ id: string; display_name: string }>('/me');
export const getDevices = () => call<{ devices: Device[] }>('/me/player/devices');
export const play = (deviceId?: string) => call(`/me/player/play${deviceId ? `?device_id=${deviceId}` : ''}`, { method: 'PUT' });
export const pause = () => call('/me/player/pause', { method: 'PUT' });
export const next = () => call('/me/player/next', { method: 'POST' });
export const previous = () => call('/me/player/previous', { method: 'POST' });
export const seek = (ms: number) => call(`/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`, { method: 'PUT' });
export const transfer = (deviceId: string, play = true) =>
  call('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [deviceId], play }) });
