// TypeScript port of Lyricify Lyrics Helper Providers/Web/BaseApi.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: instead of a shared HttpClient subclass, each Api builds its headers
// with `baseHeaders` and sends them through the app's `Http` (the proxy).
import type { Http, HttpInit } from '../../../http.ts';
import { form } from '../../../http.ts';
import type { Context } from '../../../types.ts';

export const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/63.0.3239.132 Safari/537.36';
export const COOKIE =
  'os=pc;osver=Microsoft-Windows-10-Professional-build-16299.125-64bit;appver=2.0.3.131777;channel=netease;__remember_me=true';

/** What every Api needs from the app: HTTP, persistent storage and the user's settings. */
export type ApiContext = Pick<Context, 'http' | 'store' | 'config'>;

export interface BaseOptions {
  userAgent?: string | null;
  refer?: string | null;
  cookie?: string | null;
  additional?: Record<string, string> | null;
}

/** `BaseApi.CreateRequest`'s headers. */
export function baseHeaders(o: BaseOptions): Record<string, string> {
  const h: Record<string, string> = {};
  const ua = o.userAgent === undefined ? USER_AGENT : o.userAgent;
  if (ua) h['User-Agent'] = ua;
  if (o.refer) h['Referer'] = o.refer;
  if (o.cookie) h['Cookie'] = o.cookie;
  for (const [k, v] of Object.entries(o.additional ?? {})) h[k] = v;
  return h;
}

/** `BaseApi.GetAsync` */
export const getAsync = (http: Http, url: string, o: BaseOptions, init: HttpInit = {}) =>
  http.text(url, { ...init, headers: { ...baseHeaders(o), ...init.headers } });

/** `BaseApi.PostAsync(url, Dictionary<string, string>)`: form-encoded. */
export const postFormAsync = (http: Http, url: string, o: BaseOptions, data: Record<string, string | number>) =>
  http.text(url, {
    method: 'POST',
    headers: { ...baseHeaders(o), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form(data),
  });

/** `BaseApi.PostAsync(url, Dictionary<string, object>)` / `PostJsonAsync`: JSON body. */
export const postJsonAsync = (http: Http, url: string, o: BaseOptions, data: unknown) =>
  http.text(url, {
    method: 'POST',
    headers: { ...baseHeaders(o), 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(data),
  });

/** `JsonConvert.DeserializeObject`, null on failure. */
export function parseJson<T = any>(text: string | null | undefined): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/** Newtonsoft reads properties case-insensitively; services are not consistent about casing. */
export function prop<T = any>(obj: any, name: string): T | undefined {
  if (obj == null || typeof obj !== 'object') return undefined;
  if (name in obj) return obj[name];
  const lower = name.toLowerCase();
  for (const k of Object.keys(obj)) if (k.toLowerCase() === lower) return obj[k];
  return undefined;
}
