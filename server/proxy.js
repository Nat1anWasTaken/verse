// The lyrics proxy.
//
// Browsers can't call most lyric services directly: those services send no CORS
// headers, and some of them need headers a page may not set (User-Agent,
// Origin, Referer, Cookie). The app therefore describes each request as JSON
// and posts it here; this handler performs it and streams the answer back.
//
// It is written against the web-standard Request/Response API, so the same
// file runs under `npm run dev`, `npm start` (see ./index.js), and as-is on
// Cloudflare Workers, Deno Deploy or Bun (`export default { fetch }`).
//
// Only the hosts below can be reached, so this is not an open proxy. A new
// lyrics provider that talks to a new host must add it here.

/** @typedef {{ host: string, path?: string }} Rule */

/** @type {Rule[]} */
export const ALLOWED = [
  { host: 'lrclib.net' },
  // QQ Music
  { host: 'u.y.qq.com' },
  { host: 'u6.y.qq.com' },
  { host: 'c.y.qq.com' },
  // NetEase Cloud Music
  { host: 'music.163.com' },
  { host: 'interface.music.163.com' },
  { host: 'interface3.music.163.com' },
  // KuGou
  { host: 'mobilecdn.kugou.com' },
  { host: 'lyrics.kugou.com' },
  // Apple Music (the web player page is read once for its public access token)
  { host: 'music.apple.com' },
  { host: 'amp-api.music.apple.com' },
  // Musixmatch
  { host: 'apic.musixmatch.com' },
  { host: 'apic-desktop.musixmatch.com' },
  // Spotify (web-player token and Color Lyrics)
  { host: 'open.spotify.com' },
  { host: 'spclient.wg.spotify.com' },
  { host: 'api-partner.spotify.com' },
  { host: 'api.spotify.com' },
  // Community-maintained lists of the web player's TOTP secret
  { host: 'raw.githubusercontent.com', path: '/Thereallo1026/spotify-secrets/' },
  { host: 'raw.githubusercontent.com', path: '/xyloflake/spot-secrets-go/' },
  { host: 'code.thetadev.de', path: '/ThetaDev/spotify-secrets/' },
  // Lyricify's own lyrics server
  { host: 'api.lyricify.app' },
  // Soda Music
  { host: 'api.qishui.com' },
  { host: 'beta-luna.douyin.com' },
];

const MAX_BODY = 1 << 20;
const MAX_REDIRECTS = 5;

/** Response headers worth handing back to the page. */
const PASS_HEADERS = ['content-type', 'retry-after', 'x-verse-final-url'];

/** @param {URL} url */
export function isAllowed(url) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '80' && url.port !== '443') return false;
  const host = url.hostname.toLowerCase();
  return ALLOWED.some((r) => r.host === host && (!r.path || url.pathname.startsWith(r.path)));
}

/**
 * @param {string | null} origin
 * @param {URL} self
 * @param {string[]} allowedOrigins
 * @returns {Record<string, string> | null}
 */
function corsHeaders(origin, self, allowedOrigins) {
  if (!origin) return {};
  const ok = origin === self.origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin);
  if (!ok) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-expose-headers': PASS_HEADERS.join(', '),
    'access-control-max-age': '86400',
    vary: 'origin',
  };
}

/**
 * @param {number} status
 * @param {string} message
 * @param {Record<string, string>} [cors]
 */
function fail(status, message, cors = {}) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...cors, 'content-type': 'application/json', 'x-verse-proxy-error': '1' },
  });
}

/** @param {string} b64 */
function fromBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Handle one proxy request.
 *
 * Body: `{ url, method?, headers?, body?, bodyEncoding?: 'text' | 'base64' }`.
 *
 * @param {Request} request
 * @param {{ allowedOrigins?: string[] }} [options]
 *   `allowedOrigins`: other origins whose pages may use this proxy (the
 *   proxy's own origin always may). `['*']` allows any.
 * @returns {Promise<Response>}
 */
export async function handleProxy(request, options = {}) {
  const self = new URL(request.url);
  const cors = corsHeaders(request.headers.get('origin'), self, options.allowedOrigins ?? []);
  if (cors === null) return fail(403, 'origin not allowed');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return fail(405, 'use POST', cors);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(413, 'request too large', cors);
  /** @type {{ url?: string, method?: string, headers?: Record<string, string>, body?: string, bodyEncoding?: string }} */
  let spec;
  try {
    spec = JSON.parse(raw);
  } catch {
    return fail(400, 'body must be JSON', cors);
  }
  let target;
  try {
    target = new URL(String(spec.url));
  } catch {
    return fail(400, 'invalid url', cors);
  }
  if (!isAllowed(target)) return fail(403, `host not allowed: ${target.hostname}`, cors);

  const method = (spec.method ?? 'GET').toUpperCase();
  if (!['GET', 'POST', 'PUT', 'HEAD'].includes(method)) return fail(400, 'unsupported method', cors);
  const headers = new Headers();
  for (const [k, v] of Object.entries(spec.headers ?? {})) {
    const key = k.toLowerCase();
    if (key === 'host' || key === 'content-length' || key.startsWith('x-forwarded') || key === 'connection') continue;
    headers.set(key, String(v));
  }
  if (!headers.has('user-agent'))
    headers.set(
      'user-agent',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    );
  /** @type {BodyInit | undefined} */
  let body;
  if (spec.body != null && method !== 'GET' && method !== 'HEAD') {
    body = spec.bodyEncoding === 'base64' ? fromBase64(spec.body) : String(spec.body);
  }

  let res;
  try {
    // Follow redirects by hand so that every hop is checked against the list.
    for (let hop = 0; ; hop++) {
      res = await fetch(target, { method, headers, body, redirect: 'manual' });
      const location = res.headers.get('location');
      if (res.status < 300 || res.status >= 400 || !location) break;
      if (hop === MAX_REDIRECTS) return fail(508, 'too many redirects', cors);
      target = new URL(location, target);
      if (!isAllowed(target)) return fail(403, `redirect to a host that is not allowed: ${target.hostname}`, cors);
    }
  } catch (e) {
    return fail(502, `upstream unreachable: ${e instanceof Error ? e.message : e}`, cors);
  }

  const out = new Headers(cors);
  for (const name of PASS_HEADERS) {
    const v = res.headers.get(name);
    if (v) out.set(name, v);
  }
  out.set('x-verse-final-url', target.href);
  out.set('cache-control', 'no-store');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

/** Cloudflare Workers / Deno / Bun entry: `VERSE_ALLOWED_ORIGINS` is a comma-separated list. */
export default {
  /**
   * @param {Request} request
   * @param {Record<string, string>} [env]
   */
  fetch(request, env) {
    const list = env?.VERSE_ALLOWED_ORIGINS ?? globalThis.process?.env?.VERSE_ALLOWED_ORIGINS ?? '';
    return handleProxy(request, {
      allowedOrigins: list
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  },
};
