// The few Spotify Web API calls the player needs. Playback control needs Premium.
import { accessToken } from './auth.ts';

const BASE = 'https://api.spotify.com/v1';

export class SpotifyError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call<T = unknown>(path: string, init: RequestInit = {}, retried = false): Promise<T | null> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken(retried)}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  if (res.status === 401 && !retried) return call(path, init, true);
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const reason = json?.error?.reason;
    const message =
      reason === 'PREMIUM_REQUIRED'
        ? 'Playback control needs Spotify Premium.'
        : reason === 'NO_ACTIVE_DEVICE'
          ? 'No active device. Start playing on Spotify first.'
          : (json?.error?.message ?? `Spotify answered ${res.status}`);
    throw new SpotifyError(res.status, message);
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
export const getMe = () => call<{ id: string; display_name: string; product?: string }>('/me');
export const getDevices = () => call<{ devices: Device[] }>('/me/player/devices');
export const play = (deviceId?: string) => call(`/me/player/play${deviceId ? `?device_id=${deviceId}` : ''}`, { method: 'PUT' });
export const pause = () => call('/me/player/pause', { method: 'PUT' });
export const next = () => call('/me/player/next', { method: 'POST' });
export const previous = () => call('/me/player/previous', { method: 'POST' });
export const seek = (ms: number) => call(`/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`, { method: 'PUT' });
export const transfer = (deviceId: string, play = true) => call('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [deviceId], play }) });
