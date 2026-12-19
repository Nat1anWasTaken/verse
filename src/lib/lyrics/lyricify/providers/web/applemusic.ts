// TypeScript port of Lyricify Lyrics Helper Providers/Web/AppleMusic/Api.cs and
// Response.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: the access token and storefront are cached in the app's store
// instead of static fields; the media user token comes from settings.
import { fromBase64Utf8 } from '../../../codecs/bytes.ts';
import { ProviderError } from '../../../types.ts';
import type { ApiContext } from './base.ts';
import { baseHeaders } from './base.ts';

const REFER = 'https://music.apple.com/';

interface State {
  accessToken?: string;
  storefront?: string;
  language?: string;
  cachedMut?: string;
}

const state = (ctx: ApiContext): State => ctx.store.get<State>('state') ?? {};
const save = (ctx: ApiContext, s: State) => ctx.store.set('state', s);

/** `SetMediaUserToken` reads from settings here. */
const mediaUserToken = (ctx: ApiContext) => ctx.config.mediaUserToken?.trim() || undefined;

function headers(ctx: ApiContext): Record<string, string> {
  const s = state(ctx);
  const language = s.language || 'en-US';
  const h: Record<string, string> = {
    Origin: 'https://music.apple.com',
    Accept: 'application/json',
    'Accept-Language': `${language},en;q=0.9`,
  };
  if (s.accessToken) h.Authorization = `Bearer ${s.accessToken}`;
  const mut = mediaUserToken(ctx);
  if (mut) h['media-user-token'] = mut;
  return baseHeaders({ refer: REFER, additional: h });
}

function tryReadJwt(token: string): { header: any; payload: any } | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    return { header: JSON.parse(fromBase64Utf8(parts[0])), payload: JSON.parse(fromBase64Utf8(parts[1])) };
  } catch {
    return null;
  }
}

/** `IsJwtRefreshRequired`: a minute before `exp`. */
function isJwtRefreshRequired(payload: any): boolean {
  const exp = payload?.exp;
  if (typeof exp !== 'number') return true;
  return Date.now() >= exp * 1000 - 60_000;
}

function isAccessTokenRefreshRequired(accessToken?: string): boolean {
  if (!accessToken?.trim()) return true;
  const jwt = tryReadJwt(accessToken);
  return !jwt || isJwtRefreshRequired(jwt.payload);
}

/** `EnsureInitAsync` */
async function ensureInitAsync(ctx: ApiContext) {
  const mut = mediaUserToken(ctx);
  let s = state(ctx);
  const needRefreshAccessToken = isAccessTokenRefreshRequired(s.accessToken);
  const needInit = !s.storefront || needRefreshAccessToken || s.cachedMut !== mut;
  if (!needInit) return;
  if (needRefreshAccessToken) {
    s = { ...s, accessToken: await getAccessTokenAsync(ctx) };
    save(ctx, s);
  }
  if (mut) {
    try {
      await fetchStorefrontAsync(ctx);
    } catch {
      save(ctx, { ...state(ctx), storefront: 'us', language: 'en-US' });
    }
  } else {
    save(ctx, { ...state(ctx), storefront: 'us', language: 'en-US' });
  }
  save(ctx, { ...state(ctx), cachedMut: mut });
}

/** `ShouldRefreshAccessToken` */
function shouldRefreshAccessToken(res: Response): boolean {
  if (res.status === 401) return true;
  if (res.status !== 403) return false;
  const type = res.headers.get('content-type')?.split(';')[0];
  const length = Number(res.headers.get('content-length') ?? 0);
  return type?.toLowerCase() === 'application/octet-stream' && length === 0;
}

/** `GetAsyncWithAccessTokenRetry` */
async function getWithAccessTokenRetry(ctx: ApiContext, url: string, allowRetry = true): Promise<string> {
  let res = await ctx.http.request(url, { headers: headers(ctx) });
  if (res.ok) return res.text();
  if (allowRetry && shouldRefreshAccessToken(res)) {
    save(ctx, { ...state(ctx), accessToken: await getAccessTokenAsync(ctx) });
    res = await ctx.http.request(url, { headers: headers(ctx) });
    if (res.ok) return res.text();
  }
  if (res.status === 401 || res.status === 403)
    throw new ProviderError('auth_required', `Apple Music answered ${res.status}: check the media user token`);
  if (res.status === 404) throw new ProviderError('unavailable', 'Apple Music has no such song in this storefront');
  throw new ProviderError('transport_error', `Apple Music answered ${res.status}`);
}

/** `GetAccessTokenAsync`: the public web player token, read from music.apple.com's script. */
async function getAccessTokenAsync(ctx: ApiContext): Promise<string> {
  const html = await ctx.http.text('https://music.apple.com/us/browse', { headers: baseHeaders({ refer: REFER }) });
  const jsUrls = findIndexScriptUrls(html);
  if (!jsUrls.length) throw new ProviderError('transport_error', 'AppleMusic: Failed to find index*.js');
  for (const jsUrl of jsUrls) {
    const js = await ctx.http.text(jsUrl, { headers: baseHeaders({ refer: REFER }) });
    const token = findAccessTokenInScript(js);
    if (token) return token;
  }
  throw new ProviderError('transport_error', 'AppleMusic: Failed to find access token');
}

function findIndexScriptUrls(html: string): string[] {
  const find = (re: RegExp) => [...new Set([...html.matchAll(re)].map((m) => normalizeAppleMusicAssetUrl(m[1])).filter(Boolean))];
  const urls = find(/((?:https:\/\/music\.apple\.com)?\/?assets\/index(?!-legacy)[^"'<>\s]*?\.js)/gi);
  return urls.length ? urls : find(/((?:https:\/\/music\.apple\.com)?\/?assets\/index[^"'<>\s]*?\.js)/gi);
}

function normalizeAppleMusicAssetUrl(url: string): string {
  url = (url ?? '').trim();
  if (url.toLowerCase().startsWith('https://')) return url;
  if (url.startsWith('/')) return 'https://music.apple.com' + url;
  return 'https://music.apple.com/' + url;
}

function findAccessTokenInScript(js: string): string | undefined {
  const tokens = [...new Set([...js.matchAll(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)].map((m) => m[0]))];
  return tokens
    .map((token) => ({ token, score: getAccessTokenScore(token) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.token;
}

function getAccessTokenScore(token: string): number {
  const jwt = tryReadJwt(token);
  if (!jwt || isJwtRefreshRequired(jwt.payload)) return -1;
  let score = 0;
  if (String(jwt.header?.kid ?? '').toLowerCase() === 'webplaykid') score += 100;
  if (String(jwt.payload?.iss ?? '').toLowerCase() === 'ampwebplay') score += 100;
  if (jwt.payload?.root_https_origin != null) score += 10;
  return score;
}

/** `FetchStorefrontAsync` */
async function fetchStorefrontAsync(ctx: ApiContext) {
  const json = JSON.parse(await getWithAccessTokenRetry(ctx, 'https://amp-api.music.apple.com/v1/me/storefront'));
  const data = json?.data;
  if (!data?.length) throw new Error('AppleMusic: storefront data empty');
  const storefront = data[0].id;
  if (!storefront?.trim()) throw new Error('AppleMusic: invalid storefront');
  save(ctx, { ...state(ctx), storefront, language: data[0].attributes?.defaultLanguageTag || 'en-US' });
}

export interface SongData {
  id?: string;
  attributes?: { name?: string; artistName?: string; albumName?: string; durationInMillis?: number; isrc?: string };
}

/** `Search(keyword, limit)` */
export async function search(
  ctx: ApiContext,
  keyword: string,
  limit = 20,
): Promise<{ results?: { songs?: { data?: SongData[] } } } | null> {
  await ensureInitAsync(ctx);
  const { storefront = 'us', language = 'en-US' } = state(ctx);
  const url = `https://amp-api.music.apple.com/v1/catalog/${storefront}/search?term=${encodeURIComponent(keyword)}&types=songs&limit=${limit}&l=${encodeURIComponent(language)}`;
  return JSON.parse(await getWithAccessTokenRetry(ctx, url));
}

/** `GetLyrics(songId)` + `LyricResponse.NormalizeTtml()`: the TTML, or null when there is none with timing. */
export async function getLyrics(ctx: ApiContext, songId: string): Promise<string | null> {
  await ensureInitAsync(ctx);
  const { storefront = 'us' } = state(ctx);
  const url = `https://amp-api.music.apple.com/v1/catalog/${storefront}/songs/${songId}?include[songs]=syllable-lyrics&l=${encodeURIComponent('zh-hans-cn')}&extend=ttmlLocalizations`;
  const resp = JSON.parse(await getWithAccessTokenRetry(ctx, url));
  const attr = resp?.data?.[0]?.relationships?.['syllable-lyrics']?.data?.[0]?.attributes;
  if (!attr) return null;
  // 1) prefer ttmlLocalizations, 2) fall back to ttml, 3) require timing.
  let ttml: string | undefined = attr.ttmlLocalizations;
  if (!ttml?.trim()) ttml = attr.ttml;
  return ttml?.trim() && ttml.includes('begin=') && ttml.includes('end=') ? ttml : null;
}
