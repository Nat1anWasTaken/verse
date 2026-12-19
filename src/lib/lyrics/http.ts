import { ProviderError } from './types.ts';
import { toBase64 } from './codecs/bytes.ts';

export interface HttpInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  /** Appended to the URL, `undefined` values skipped. */
  query?: Record<string, string | number | boolean | null | undefined>;
  /**
   * The service sends CORS headers and needs no forbidden headers, so a
   * browser may call it without the proxy (LRCLIB, the Spotify Web API).
   */
  direct?: boolean;
  timeoutMs?: number;
}

/** Performs one request. The browser sends it through the proxy; Node and tests fetch directly. */
export type Transport = (url: string, init: Omit<HttpInit, 'query' | 'timeoutMs'> & { signal: AbortSignal }) => Promise<Response>;

export interface Http {
  /** Raw response, whatever its status. Throws `transport_error` only when nothing came back. */
  request(url: string, init?: HttpInit): Promise<Response>;
  /** Body of a 2xx response; other statuses throw a `ProviderError` that says what happened. */
  text(url: string, init?: HttpInit): Promise<string>;
  json<T = any>(url: string, init?: HttpInit): Promise<T>;
  bytes(url: string, init?: HttpInit): Promise<Uint8Array>;
}

export function withQuery(url: string, query?: HttpInit['query']): string {
  if (!query) return url;
  const u = new URL(url);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) u.searchParams.append(k, String(v));
  return u.href;
}

/** Form-encode a flat object (`application/x-www-form-urlencoded`). */
export function form(data: Record<string, string | number>): string {
  return new URLSearchParams(Object.entries(data).map(([k, v]) => [k, String(v)])).toString();
}

export function statusError(res: Response, url: string): ProviderError {
  const host = new URL(url).hostname;
  if (res.headers.get('x-verse-proxy-error')) return new ProviderError('transport_error', `proxy refused ${host} (${res.status})`);
  if (res.status === 401 || res.status === 403) return new ProviderError('auth_required', `${host} answered ${res.status}`);
  if (res.status === 429)
    return new ProviderError('rate_limited', `${host} is rate limiting (retry after ${res.headers.get('retry-after') ?? '?'} s)`);
  if (res.status === 404) return new ProviderError('unavailable', `${host} has no such item`);
  return new ProviderError('transport_error', `${host} answered ${res.status}`);
}

export function createHttp(transport: Transport, signal: AbortSignal): Http {
  async function request(url: string, init: HttpInit = {}): Promise<Response> {
    const full = withQuery(url, init.query);
    const s = AbortSignal.any([signal, AbortSignal.timeout(init.timeoutMs ?? 10_000)]);
    try {
      return await transport(full, { method: init.method, headers: init.headers, body: init.body, direct: init.direct, signal: s });
    } catch (e) {
      if (signal.aborted) throw e;
      throw new ProviderError('transport_error', `${new URL(full).hostname}: ${e instanceof Error ? e.message : e}`);
    }
  }
  async function ok(url: string, init?: HttpInit) {
    const res = await request(url, init);
    if (!res.ok) throw statusError(res, withQuery(url, init?.query));
    return res;
  }
  return {
    request,
    text: async (url, init) => (await ok(url, init)).text(),
    async json(url, init) {
      const text = await (await ok(url, init)).text();
      try {
        return JSON.parse(text);
      } catch {
        throw new ProviderError('parse_error', `${new URL(url).hostname} did not answer with JSON`);
      }
    },
    bytes: async (url, init) => new Uint8Array(await (await ok(url, init)).arrayBuffer()),
  };
}

/** Plain `fetch`: for Node, tests, and services that allow it. */
export const directTransport: Transport = (url, { method, headers, body, signal }) =>
  fetch(url, { method, headers, body: body as BodyInit | undefined, signal, redirect: 'follow' });

/**
 * Sends requests through the proxy in `server/proxy.js`. Requests marked
 * `direct` go straight to the service and fall back to the proxy if the
 * browser blocks them.
 */
export function proxyTransport(proxyUrl: string): Transport {
  return async (url, init) => {
    if (init.direct) {
      try {
        return await directTransport(url, init);
      } catch (e) {
        if (init.signal.aborted) throw e;
      }
    }
    const binary = init.body instanceof Uint8Array;
    return fetch(proxyUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: init.signal,
      body: JSON.stringify({
        url,
        method: init.method ?? 'GET',
        headers: init.headers ?? {},
        body: init.body == null ? undefined : binary ? toBase64(init.body as Uint8Array) : init.body,
        bodyEncoding: binary ? 'base64' : 'text',
      }),
    });
  };
}
