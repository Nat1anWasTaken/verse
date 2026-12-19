// TypeScript port of Lyricify Lyrics Helper Providers/Web/MusixMatch/Api.cs and
// ApiOptions.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: the user token lives in the app's store (so it survives reloads)
// and can be set in settings; options are picked by `config.profile`
// ("android", the default, or "desktop"). Vanity-id resolution
// (`ResolveTrackAsync` with a URL) is not ported.
import { ProviderError } from '../../../types.ts';
import type { ApiContext } from './base.ts';

const REQUEST_RETRY_COUNT = 5;
const RESULT_RETRY_COUNT = 5;

export interface ApiOptions {
  apiBaseUrl: string;
  appId: string;
  userAgent: string;
  cookie: string;
  timeoutMs: number;
  requestIdFactory: () => string;
}

/** `ApiOptions.UseAndroid()` */
export const ANDROID: ApiOptions = {
  apiBaseUrl: 'https://apic.musixmatch.com/ws/1.1/',
  appId: 'android-player-v1.0',
  userAgent: 'Dalvik/2.1.0 (Linux; U; Android 13)',
  cookie: 'AWSELB=0; AWSELBCORS=0',
  timeoutMs: 4000,
  requestIdFactory: () => crypto.randomUUID().replaceAll('-', ''),
};

/** `ApiOptions.UseDesktop()` */
export const DESKTOP: ApiOptions = {
  apiBaseUrl: 'https://apic-desktop.musixmatch.com/ws/1.1/',
  appId: 'web-desktop-app-v1.0',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/63.0.3239.132 Safari/537.36',
  cookie: 'AWSELB=0; AWSELBCORS=0',
  timeoutMs: 4000,
  requestIdFactory: () => String(Date.now()),
};

export const options = (ctx: ApiContext): ApiOptions => (ctx.config.profile === 'desktop' ? DESKTOP : ANDROID);

export interface MxmTrack {
  track_id: number;
  track_isrc?: string;
  commontrack_vanity_id?: string;
  track_name: string;
  track_length: number;
  instrumental?: number;
  has_lyrics?: number;
  has_subtitles?: number;
  has_richsync?: number;
  album_name: string;
  artist_name: string;
  [k: string]: unknown;
}

export class RequestCaptchaException extends ProviderError {
  constructor() {
    super('rate_limited', 'Hit 401 error with Captcha hint.');
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;
let queue: Promise<unknown> = Promise.resolve();

const tokenKey = (o: ApiOptions) => `token:${o.appId}`;
const isUsableToken = (token: string | null | undefined): token is string =>
  !!token && token.trim() !== '' && token !== 'null' && [...token].some((c) => c !== '0');

function getUserToken(ctx: ApiContext): string | undefined {
  const fromSettings = ctx.config.userToken?.trim();
  if (isUsableToken(fromSettings)) return fromSettings;
  const stored = ctx.store.get<string>(tokenKey(options(ctx)));
  return isUsableToken(stored) ? stored : undefined;
}

/** `GetResponseAsync`: requests are serialized and spaced at least 250 ms apart. */
function getResponseAsync(ctx: ApiContext, url: string): Promise<{ ok: boolean; status: number; content: string }> {
  const o = options(ctx);
  const run = async () => {
    const elapsed = Date.now() - lastRequest;
    if (elapsed < 250) await sleep(250 - elapsed);
    try {
      const res = await ctx.http.request(url, { headers: { 'User-Agent': o.userAgent, Cookie: o.cookie }, timeoutMs: o.timeoutMs });
      return { ok: res.ok, status: res.status, content: await res.text() };
    } finally {
      lastRequest = Date.now();
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

/** `RequestTokenAsync` */
async function requestTokenAsync(ctx: ApiContext): Promise<any> {
  const o = options(ctx);
  const url = `${o.apiBaseUrl}token.get?user_language=en&app_id=${encodeURIComponent(o.appId)}&t=${encodeURIComponent(o.requestIdFactory())}`;
  const response = await getResponseAsync(ctx, url);
  if (!response.ok) throw new ProviderError('transport_error', `Musixmatch returned HTTP ${response.status}.`);
  if (!response.content.trim()) return null;
  const json = JSON.parse(response.content);
  const statusCode = json?.message?.header?.status_code;
  const hint: string | undefined = json?.message?.header?.hint;
  if (statusCode === 401 && hint?.toLowerCase() === 'captcha') throw new RequestCaptchaException();
  if (statusCode !== 200)
    throw new ProviderError('auth_required', `Musixmatch returned API status ${statusCode ?? 'unknown'}${hint ? ` (${hint}).` : '.'}`);
  return json;
}

/** `GetToken()` */
export const getToken = requestTokenAsync;

/** `EnsureUserTokenAsync` */
async function ensureUserTokenAsync(ctx: ApiContext): Promise<string> {
  const existing = getUserToken(ctx);
  if (existing) return existing;
  const response = await requestTokenAsync(ctx);
  const token = response?.message?.body?.user_token;
  if (isUsableToken(token)) {
    ctx.store.set(tokenKey(options(ctx)), token);
    return token;
  }
  throw new ProviderError('auth_required', 'Musixmatch token request failed.');
}

/** `SendApiRequestAsync`: adds the token and common parameters, retries with backoff. */
async function sendApiRequestAsync(ctx: ApiContext, request: string): Promise<any> {
  const o = options(ctx);
  let lastError: unknown = null;
  for (let attempt = 0; attempt < REQUEST_RETRY_COUNT; attempt++) {
    try {
      const token = await ensureUserTokenAsync(ctx);
      const separator = request.includes('?') ? '&' : '?';
      const url =
        o.apiBaseUrl +
        request +
        separator +
        `usertoken=${encodeURIComponent(token)}&format=json&app_id=${encodeURIComponent(o.appId)}&t=${encodeURIComponent(o.requestIdFactory())}`;
      const response = await getResponseAsync(ctx, url);
      if (!response.content.trim()) throw new ProviderError('transport_error', `Musixmatch returned HTTP ${response.status}.`);
      const json = JSON.parse(response.content);
      const statusCode = json?.message?.header?.status_code;
      const hint: string | undefined = json?.message?.header?.hint;
      if (statusCode === 404) return json;
      if (!response.ok) throw new ProviderError('transport_error', `Musixmatch returned HTTP ${response.status}.`);
      if (statusCode === 200) return json;
      if (statusCode === 401 && hint?.toLowerCase() === 'renew') ctx.store.delete(tokenKey(o));
      else if (statusCode === 401 && hint?.toLowerCase() === 'captcha') throw new RequestCaptchaException();
      lastError = new ProviderError(
        'transport_error',
        `Musixmatch returned API status ${statusCode ?? 'unknown'}${hint ? ` (${hint}).` : '.'}`,
      );
    } catch (e) {
      if (e instanceof RequestCaptchaException) throw e;
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      lastError = e;
    }
    // `DelayBeforeRequestRetryAsync`
    if (attempt + 1 < REQUEST_RETRY_COUNT) await sleep(Math.min(500 * (1 << attempt), 2000));
  }
  throw lastError instanceof ProviderError
    ? lastError
    : new ProviderError('transport_error', 'Musixmatch request failed after all retries.');
}

const getBody = (response: any) => response?.message?.body;

/** `GetMatchedTrack` */
const getMatchedTrack = (response: any): MxmTrack | undefined =>
  getBody(response)?.macro_calls?.['matcher.track.get']?.message?.body?.track;

function addParameter(parameters: string[], name: string, value?: string | null) {
  if (value && value.trim()) parameters.push(`${name}=${encodeURIComponent(value)}`);
}

/** `Tokenize` */
const tokenize = (value?: string | null) =>
  (value ?? '')
    .toLowerCase()
    .split(/[ \-_/,.()[\]&]/)
    .filter((t) => t.length > 1);

/** `HasRelatedResult` */
function hasRelatedResult(results: MxmTrack[], keyword?: string | null, title?: string | null, artist?: string | null): boolean {
  const keywordTokens = tokenize(keyword);
  const titleTokens = tokenize(title);
  const artistTokens = tokenize(artist);
  if (!keywordTokens.length && !titleTokens.length && !artistTokens.length) return true;
  return results.some((result) => {
    const actualTitle = result.track_name.toLowerCase();
    const actualArtists = result.artist_name.toLowerCase();
    if (titleTokens.length && !titleTokens.every((t) => actualTitle.includes(t))) return false;
    if (artistTokens.length && !artistTokens.some((t) => actualArtists.includes(t))) return false;
    if (!keywordTokens.length) return true;
    const actual = `${actualTitle} ${actualArtists}`;
    const requiredMatches = Math.max(1, Math.ceil(keywordTokens.length * 0.6));
    return keywordTokens.filter((t) => actual.includes(t)).length >= requiredMatches;
  });
}

/** `SearchTracksAsync(keyword, track, artist, duration)`: duration in seconds. */
export async function searchTracksAsync(
  ctx: ApiContext,
  keyword?: string | null,
  track?: string | null,
  artist?: string | null,
  duration?: number | null,
): Promise<MxmTrack[]> {
  const parameters = ['page_size=10', 'page=1', 's_track_rating=desc'];
  addParameter(parameters, 'q', keyword);
  addParameter(parameters, 'q_track', track);
  addParameter(parameters, 'q_artist', artist);
  if (duration != null && duration > 0) parameters.push(`q_duration=${duration}`);
  const request = 'track.search?' + parameters.join('&');
  for (let attempt = 0; attempt < RESULT_RETRY_COUNT; attempt++) {
    const response = await sendApiRequestAsync(ctx, request);
    const list = getBody(response)?.track_list;
    if (Array.isArray(list)) {
      const results: MxmTrack[] = list.map((item: any) => item?.track).filter(Boolean);
      if (results.length && hasRelatedResult(results, keyword, track, artist)) return results;
    }
    // `DelayBeforeResultRetryAsync`
    if (attempt + 1 < RESULT_RETRY_COUNT) await sleep(Math.min(200 * (attempt + 1), 800));
  }
  return [];
}

/** `GetTrack(track, artist, duration)`: the best search hit, wrapped as a confident match. */
export async function getTrack(ctx: ApiContext, track: string, artist: string, duration?: number | null) {
  const result = (await searchTracksAsync(ctx, null, track, artist, duration))[0];
  if (!result) return null;
  return { message: { header: { status_code: 200, confidence: 1000 }, body: { track: result } } };
}

/** `ResolveTrackAsync(identifier)` for numeric ids. */
export async function resolveTrackAsync(ctx: ApiContext, identifier: string): Promise<MxmTrack | null> {
  if (!/^\d+$/.test(identifier)) return null;
  const trackId = Number(identifier);
  const response = await sendApiRequestAsync(ctx, `track.get?track_id=${trackId}`);
  const track: MxmTrack | undefined = getBody(response)?.track;
  if (track?.track_id === trackId) return track;
  const matched = getMatchedTrack(await getLyricsResponseAsync(ctx, trackId));
  return matched?.track_id === trackId ? matched : null;
}

/** `GetLyricsResponseAsync` */
const getLyricsResponseAsync = (ctx: ApiContext, trackId: number) =>
  sendApiRequestAsync(
    ctx,
    `macro.subtitles.get?namespace=lyrics_richsynched&optional_calls=track.richsync&subtitle_format=lrc&track_id=${trackId}&f_subtitle_length_max_deviation=40`,
  );

/** `GetFullLyricsRaw(trackId, expectedVanityId)`: the macro response as JSON text, or null. */
export async function getFullLyricsRaw(ctx: ApiContext, trackId: string, expectedVanityId?: string | null): Promise<string | null> {
  if (!/^\d+$/.test(trackId)) return null;
  const id = Number(trackId);
  const normalizeVanity = (v?: string | null) =>
    decodeURIComponent(v ?? '')
      .trim()
      .replace(/^\/+|\/+$/g, '');
  for (let attempt = 0; attempt < RESULT_RETRY_COUNT; attempt++) {
    const response = await getLyricsResponseAsync(ctx, id);
    const matched = getMatchedTrack(response);
    if (
      matched?.track_id === id &&
      (!expectedVanityId?.trim() ||
        normalizeVanity(matched.commontrack_vanity_id).toLowerCase() === normalizeVanity(expectedVanityId).toLowerCase())
    )
      return JSON.stringify(response);
    if (attempt + 1 < RESULT_RETRY_COUNT) await sleep(Math.min(200 * (attempt + 1), 800));
  }
  return null;
}

/** `GetTranslationsRaw(trackId, language)` */
export async function getTranslationsRaw(ctx: ApiContext, trackId: string, language = 'zh'): Promise<string | null> {
  const response = await sendApiRequestAsync(
    ctx,
    `crowd.track.translations.get?translation_fields_set=minimal&selected_language=${encodeURIComponent(language)}&track_id=${encodeURIComponent(trackId)}&comment_format=text&part=user`,
  );
  return response ? JSON.stringify(response) : null;
}
