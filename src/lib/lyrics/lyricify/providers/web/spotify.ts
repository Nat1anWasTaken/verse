// TypeScript port of Lyricify Lyrics Helper Providers/Web/Spotify/Api.cs and
// Models.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: the token is cached in the app's store; sp_dc comes from settings.
// The Android cookie-container retry is not needed (the proxy sends the Cookie
// header as given).
import { ProviderError } from '../../../types.ts';
import type { ApiContext } from './base.ts';
import { totp } from './totp.ts';

const TOKEN_URL = 'https://open.spotify.com/api/token';
const SEARCH_URL = 'https://api.spotify.com/v1/search';
const PATHFINDER_SEARCH_URL = 'https://api-partner.spotify.com/pathfinder/v1/query';
const SERVER_TIME_URL = 'https://open.spotify.com/api/server-time';
const SECRET_KEY_URLS = [
  'https://code.thetadev.de/ThetaDev/spotify-secrets/raw/branch/main/secrets/secretDict.json',
  'https://raw.githubusercontent.com/Thereallo1026/spotify-secrets/refs/heads/main/secrets/secretDict.json',
  'https://raw.githubusercontent.com/xyloflake/spot-secrets-go/main/secrets/secretDict.json',
];
const BUNDLED_SECRET_JSON =
  '{"59":[123,105,79,70,110,59,52,125,60,49,80,70,89,75,80,86,63,53,123,37,117,49,52,93,77,62,47,86,48,104,68,72],"60":[79,109,69,123,90,65,46,74,94,34,58,48,70,71,92,85,122,63,91,64,87,87],"61":[44,55,47,42,70,40,34,114,76,74,50,111,120,97,75,76,94,102,43,69,49,120,118,80,64,78]}';
const SPOTIFY_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const PATHFINDER_SEARCH_HASHES = [
  '0dff51c99e552b992377a2a6f40d213dc42b62db86ca0bcf16cf3934aec1aae6',
  '75bbf6bfcfdf85b8fc828417bfad92b7cd66bf7f556d85670f4da8292373ebec',
];

export interface SpotifyTrackCandidate {
  id: string;
  title: string;
  artistName: string;
  albumName: string;
  durationMs?: number;
}

/** `NormalizeSpDc`: accepts a bare value or a whole cookie header. */
export function normalizeSpDc(spDc?: string | null): string {
  let value = spDc?.trim() ?? '';
  const cookieValue = value
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.toLowerCase().startsWith('sp_dc='));
  if (cookieValue) value = cookieValue.slice('sp_dc='.length).trim();
  return value.trim().replace(/^"+|"+$/g, '');
}

interface Token {
  accessToken: string;
  expiration: number;
  spDc: string;
}

const spDcOf = (ctx: ApiContext) => normalizeSpDc(ctx.config.spDc);

/** `EnsureAccessTokenAsync` */
async function ensureAccessTokenAsync(ctx: ApiContext): Promise<string> {
  const spDc = spDcOf(ctx);
  if (!spDc) throw new ProviderError('auth_required', 'Spotify sp_dc is not configured.');
  const t = ctx.store.get<Token>('token');
  if (t?.accessToken && t.spDc === spDc && Date.now() < t.expiration) return t.accessToken;
  return refreshAccessTokenAsync(ctx);
}

/** `RefreshAccessTokenAsync` */
async function refreshAccessTokenAsync(ctx: ApiContext): Promise<string> {
  const spDc = spDcOf(ctx);
  if (!spDc) throw new ProviderError('auth_required', 'Spotify sp_dc is not configured.');
  const payload = await requestAccessTokenAsync(ctx, spDc);
  ctx.store.set('token', { accessToken: payload.accessToken, expiration: payload.accessTokenExpirationTimestampMs, spDc } satisfies Token);
  return payload.accessToken;
}

/** `RequestAccessTokenAsync` */
async function requestAccessTokenAsync(ctx: ApiContext, spDc: string) {
  let parameters = await buildTokenParametersAsync(ctx);
  let response = await sendTokenRequestAsync(ctx, parameters, spDc);
  if (response.status === 400) {
    parameters = await buildTokenParametersAsync(ctx, true);
    response = await sendTokenRequestAsync(ctx, parameters, spDc);
  }
  const text = await response.text();
  if (response.status === 401 || response.status === 403) throw new ProviderError('auth_required', 'Spotify sp_dc is invalid.');
  if (!response.ok)
    throw new ProviderError(
      'transport_error',
      `Failed to refresh Spotify access token. HTTP ${response.status}: ${text.trim().slice(0, 180)}`,
    );
  const payload = JSON.parse(text);
  if (payload?.isAnonymous === true || !payload?.accessToken?.trim()) throw new ProviderError('auth_required', 'Spotify sp_dc is invalid.');
  return payload as { accessToken: string; accessTokenExpirationTimestampMs: number };
}

function sendTokenRequestAsync(ctx: ApiContext, parameters: [string, string][], spDc?: string) {
  const query = parameters.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const headers: Record<string, string> = {
    'User-Agent': SPOTIFY_USER_AGENT,
    Accept: 'application/json',
    'App-Platform': 'WebPlayer',
    Origin: 'https://open.spotify.com',
    Referer: 'https://open.spotify.com/',
  };
  if (spDc) headers.Cookie = `sp_dc=${spDc}`;
  return ctx.http.request(`${TOKEN_URL}?${query}`, { headers });
}

/** `BuildTokenParametersAsync` */
async function buildTokenParametersAsync(ctx: ApiContext, useLegacyParameters = false): Promise<[string, string][]> {
  const serverTime = (await ctx.http.json(SERVER_TIME_URL, { headers: { 'User-Agent': SPOTIFY_USER_AGENT } }))?.serverTime;
  if (typeof serverTime !== 'number') throw new ProviderError('transport_error', 'Spotify server time is invalid.');
  const [secret, version] = await fetchLatestSecretAsync(ctx);
  const code = await totp(secret, serverTime);
  const parameters: [string, string][] = [
    ['reason', useLegacyParameters ? 'transport' : 'init'],
    ['productType', 'web-player'],
    ['totp', code],
    ['totpVer', version],
    ['totpServer', code],
  ];
  if (useLegacyParameters) parameters.push(['ts', String(Math.floor(Date.now() / 1000))]);
  return parameters;
}

/** `FetchLatestSecretAsync`: the newest web-player TOTP secret, from community lists or the bundled copy. */
async function fetchLatestSecretAsync(ctx: ApiContext): Promise<[string, string]> {
  const cached = ctx.store.get<{ at: number; value: [string, string] }>('secret');
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.value;
  for (const url of SECRET_KEY_URLS) {
    try {
      const parsed = tryParseSecretPayload(await ctx.http.text(url, { headers: {} }));
      if (parsed) {
        ctx.store.set('secret', { at: Date.now(), value: parsed });
        return parsed;
      }
    } catch {
      // try the next list
    }
  }
  const fallback = tryParseSecretPayload(BUNDLED_SECRET_JSON);
  if (fallback) return fallback;
  throw new ProviderError('transport_error', 'Spotify secret payload is invalid.');
}

function tryParseSecretPayload(raw: string): [string, string] | null {
  try {
    const json = JSON.parse(raw);
    const latest = Object.keys(json)
      .filter((k) => /^-?\d+$/.test(k))
      .sort((a, b) => Number(b) - Number(a))[0];
    const array = json[latest];
    if (!Array.isArray(array)) return null;
    const transformed = array.map((value: number, index: number) => String((value ?? 0) ^ ((index % 33) + 9)));
    return [transformed.join(''), latest];
  } catch {
    return null;
  }
}

/** `GetAuthorizedJsonAsync`: refreshes the token once on 401/403. */
async function getAuthorizedJsonAsync(ctx: ApiContext, url: string, extra: Record<string, string> = {}): Promise<string> {
  const send = async () =>
    ctx.http.request(url, {
      headers: { 'User-Agent': SPOTIFY_USER_AGENT, Authorization: `Bearer ${await ensureAccessTokenAsync(ctx)}`, ...extra },
    });
  let response = await send();
  if (response.ok) return response.text();
  if (response.status === 401 || response.status === 403) {
    await refreshAccessTokenAsync(ctx);
    response = await send();
    if (response.ok) return response.text();
    if (response.status === 401 || response.status === 403)
      throw new ProviderError('auth_required', 'Spotify access token is invalid or expired.');
  }
  if (response.status === 404) throw new ProviderError('unavailable', 'Spotify has no lyrics for this track');
  if (response.status === 429) throw new ProviderError('rate_limited', 'Spotify is rate limiting');
  throw new ProviderError('transport_error', `Spotify answered ${response.status}`);
}

/** `GetLyrics(trackId)`: Color Lyrics JSON. */
export function getLyrics(ctx: ApiContext, trackId: string): Promise<string> {
  const url = `https://spclient.wg.spotify.com/color-lyrics/v2/track/${trackId}?format=json&market=from_token`;
  return getAuthorizedJsonAsync(ctx, url, { 'App-platform': 'WebPlayer' });
}

/** `SearchTrackCandidates(song, artist, limit)` */
export async function searchTrackCandidates(ctx: ApiContext, song: string, artist: string, limit = 10): Promise<SpotifyTrackCandidate[]> {
  await ensureAccessTokenAsync(ctx);
  const viaPathfinder = await searchTrackCandidatesViaPathfinder(ctx, song, artist, limit);
  if (viaPathfinder.length) return viaPathfinder;
  return searchTrackCandidatesViaWebApi(ctx, song, artist, limit);
}

async function searchTrackCandidatesViaPathfinder(
  ctx: ApiContext,
  song: string,
  artist: string,
  limit: number,
): Promise<SpotifyTrackCandidate[]> {
  const searchTerm = [song, artist].filter((t) => t?.trim()).join(' ');
  if (!searchTerm.trim()) return [];
  for (const hash of PATHFINDER_SEARCH_HASHES) {
    const variables = JSON.stringify({ searchTerm, offset: 0, limit, numberOfTopResults: Math.min(5, limit) });
    const extensions = JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } });
    const url = `${PATHFINDER_SEARCH_URL}?operationName=searchDesktop&variables=${encodeURIComponent(variables)}&extensions=${encodeURIComponent(extensions)}`;
    const send = async () =>
      ctx.http.request(url, {
        headers: {
          'User-Agent': SPOTIFY_USER_AGENT,
          Accept: 'application/json',
          Authorization: `Bearer ${await ensureAccessTokenAsync(ctx)}`,
        },
      });
    let response = await send();
    if (response.status === 401 || response.status === 403) {
      await refreshAccessTokenAsync(ctx);
      response = await send();
    }
    if (response.status === 404 || response.status === 400) continue;
    if (!response.ok) throw new ProviderError('transport_error', `Spotify Pathfinder answered ${response.status}`);
    const parsed = parsePathfinderTrackCandidates(await response.text());
    if (parsed.length) return parsed;
  }
  return [];
}

async function searchTrackCandidatesViaWebApi(
  ctx: ApiContext,
  song: string,
  artist: string,
  limit: number,
): Promise<SpotifyTrackCandidate[]> {
  const keyword = [song, artist].filter((t) => t?.trim()).join(' ');
  const url = `${SEARCH_URL}?q=${encodeURIComponent(keyword)}&type=track&limit=${limit}&market=from_token`;
  const result = JSON.parse(await getAuthorizedJsonAsync(ctx, url));
  return (result?.tracks?.items ?? [])
    .map((t: any) => ({
      id: t.id ?? '',
      title: t.name ?? '',
      artistName: (t.artists ?? [])
        .map((a: any) => a.name)
        .filter((a: string) => a?.trim())
        .join(', '),
      albumName: t.album?.name ?? '',
      durationMs: t.duration_ms,
    }))
    .filter((t: SpotifyTrackCandidate) => t.id.trim() && t.title.trim());
}

function parsePathfinderTrackCandidates(json: string): SpotifyTrackCandidate[] {
  try {
    const root = JSON.parse(json);
    for (const array of [root?.data?.searchV2?.tracks?.items, root?.data?.search?.tracks?.items]) {
      if (!Array.isArray(array) || !array.length) continue;
      const parsed = array.map(parsePathfinderTrackCandidate).filter((t): t is SpotifyTrackCandidate => !!t);
      if (parsed.length) return parsed;
    }
  } catch {
    // fall through
  }
  return [];
}

function parsePathfinderTrackCandidate(raw: any): SpotifyTrackCandidate | null {
  const dataNode = raw?.data ?? raw;
  const id = dataNode?.id ?? spotifyIdFromUri(dataNode?.uri);
  const title = dataNode?.name ?? dataNode?.track?.name ?? '';
  const albumName = dataNode?.albumOfTrack?.name ?? dataNode?.album?.name ?? '';
  const artistItems: any[] = dataNode?.artists?.items ?? dataNode?.track?.artists?.items ?? [];
  const artistNames = artistItems
    .map((item) => item?.profile?.name ?? item?.data?.name ?? item?.data?.profile?.name ?? item?.name)
    .filter((n) => n?.trim());
  if (!id?.trim() || !title?.trim()) return null;
  return { id, title, artistName: artistNames.join(', '), albumName };
}

function spotifyIdFromUri(uri?: string | null): string | null {
  const prefix = 'spotify:track:';
  return uri?.startsWith(prefix) ? uri.slice(prefix.length) : null;
}
