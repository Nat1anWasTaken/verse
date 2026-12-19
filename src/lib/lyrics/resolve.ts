// Picks the lyrics for a track from the enabled providers.
//
// The selection follows "How the mobile app finds lyrics" (Lyricify Mobile
// 1.6.2, §1): for each provider in the user's order, use a known ID when
// possible, otherwise search; try up to three distinct candidates that match
// well enough; return as soon as a strong match has the preferred timing,
// keeping the best fallback otherwise.
//
// The one change is scheduling: the guide runs providers one after another;
// here they all start at once, but results are still *accepted* strictly in
// the user's order, so a fast low-priority source never beats a slower
// higher-priority one that delivers what was asked. Once a result is
// accepted, the rest are cancelled.
import { createHttp, type Transport } from './http.ts';
import { MatchType } from './lyricify/models/index.ts';
import type { ProviderInfo } from './providers.ts';
import { type Context, ProviderError, type Result, type Status, type Store, type Track } from './types.ts';

export interface ResolveOptions {
  providers: ProviderInfo[];
  configOf: (id: string) => Record<string, string>;
  storeOf: (id: string) => Store;
  transport: Transport;
  preferred: 'word' | 'line';
  /** Candidates below this are not fetched. */
  minimumMatch?: number;
  /** At or above this a match is "strong". */
  strongMatch?: number;
  spotifyUser?: string;
  signal?: AbortSignal;
  /** Called as each provider finishes, for progress display. */
  onResult?: (r: Result) => void;
  timeoutMs?: number;
}

export interface Resolution {
  result: Result;
  /** What every provider came back with, in order. */
  attempts: Result[];
}

const RANK: Partial<Record<Status, number>> = { word: 3, line: 2, plain: 1 };
const usable = (r: Result) => r.status === 'word' || r.status === 'line' || r.status === 'plain';
const meets = (r: Result, preferred: 'word' | 'line') => (RANK[r.status] ?? 0) >= RANK[preferred]!;

/** Better fallback: stronger match first, then better timing, then earlier provider (stable sort). */
function better(a: Result | undefined, b: Result, strong: number): Result {
  if (!a) return b;
  const tier = (r: Result) => ((r.match ?? 0) >= strong ? 2 : 1);
  if (tier(b) !== tier(a)) return tier(b) > tier(a) ? b : a;
  if ((RANK[b.status] ?? 0) !== (RANK[a.status] ?? 0)) return (RANK[b.status] ?? 0) > (RANK[a.status] ?? 0) ? b : a;
  return a;
}

function failure(source: string, e: unknown): Result {
  if (e instanceof ProviderError) return { source, status: e.status, message: e.message };
  return { source, status: 'transport_error', message: e instanceof Error ? e.message : String(e) };
}

/** One provider's best answer for the track. */
export async function runProvider(
  p: ProviderInfo,
  track: Track,
  ctx: Context,
  o: Pick<ResolveOptions, 'preferred' | 'minimumMatch' | 'strongMatch'>,
): Promise<Result> {
  const minimum = o.minimumMatch ?? MatchType.Medium;
  const strong = o.strongMatch ?? MatchType.High;
  let fail: Result = { source: p.id, status: 'no_match' };
  if (p.lookup) {
    try {
      const r = await p.lookup(track, ctx);
      if (r && (usable(r) || r.status === 'instrumental')) return { ...r, source: p.id, match: r.match ?? MatchType.Perfect };
      if (r) fail = r;
    } catch (e) {
      if (ctx.signal.aborted) throw e;
      fail = failure(p.id, e);
    }
  }
  if (!p.search || !p.fetch) return fail;
  let hits;
  try {
    hits = await p.search(track, ctx);
  } catch (e) {
    if (ctx.signal.aborted) throw e;
    return failure(p.id, e);
  }
  const seen = new Set<string>();
  const eligible = hits.filter((h) => (h.matchType ?? MatchType.NoMatch) >= minimum && !seen.has(h.id) && seen.add(h.id)).slice(0, 3);
  if (!eligible.length)
    return { source: p.id, status: 'no_match', message: hits.length ? 'no candidate matched well enough' : 'no search results' };
  let best: Result | undefined;
  for (const c of eligible) {
    let r: Result;
    try {
      r = { ...(await p.fetch(c, track, ctx)), source: p.id, match: c.matchType };
    } catch (e) {
      if (ctx.signal.aborted) throw e;
      fail = failure(p.id, e);
      continue;
    }
    const isStrong = (c.matchType ?? 0) >= strong;
    if (r.status === 'instrumental' && isStrong) return r;
    if (usable(r)) {
      if (isStrong && meets(r, o.preferred)) return r;
      best = better(best, r, strong);
    } else fail = r;
  }
  return best ?? fail;
}

export async function resolve(track: Track, o: ResolveOptions): Promise<Resolution> {
  const strong = o.strongMatch ?? MatchType.High;
  const outer = o.signal ?? new AbortController().signal;
  const controller = new AbortController();
  const signal = AbortSignal.any([outer, controller.signal]);
  const http = createHttp(o.transport, signal);
  const timeout = o.timeoutMs ?? 20_000;

  const active = o.providers.filter((p) => (p.appliesTo?.(track) ?? true) && (p.isConfigured?.(o.configOf(p.id)) ?? true));
  const attempts: Result[] = o.providers
    .filter((p) => !active.includes(p))
    .map((p) => ({
      source: p.id,
      status: p.appliesTo?.(track) === false ? 'unavailable' : 'auth_required',
      message: p.appliesTo?.(track) === false ? 'not for this track' : 'not set up',
    }));

  const tasks = active.map((p) => {
    const ctx: Context = { http, signal, config: o.configOf(p.id), store: o.storeOf(p.id), spotifyUser: o.spotifyUser };
    const run = runProvider(p, track, ctx, o).catch((e): Result => failure(p.id, e));
    const timer = new Promise<Result>((r) =>
      setTimeout(() => r({ source: p.id, status: 'transport_error', message: 'timed out' }), timeout),
    );
    return Promise.race([run, timer]).then((r) => {
      o.onResult?.(r);
      return r;
    });
  });

  let fallback: Result | undefined;
  try {
    for (const task of tasks) {
      const r = await task;
      if (outer.aborted) throw outer.reason;
      attempts.push(r);
      const isStrong = (r.match ?? 0) >= strong;
      if ((r.status === 'instrumental' && isStrong) || (usable(r) && isStrong && meets(r, o.preferred))) return { result: r, attempts };
      if (usable(r)) fallback = better(fallback, r, strong);
    }
  } finally {
    controller.abort();
  }
  if (fallback) return { result: fallback, attempts };
  // The most informative failure: something was found but unusable > needs setup > nothing.
  const order: Status[] = ['parse_error', 'rate_limited', 'transport_error', 'unavailable', 'no_match', 'auth_required'];
  const worst = [...attempts].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
  return {
    result: {
      source: worst?.source ?? '',
      status: worst?.status === 'auth_required' ? 'no_match' : (worst?.status ?? 'no_match'),
      message: worst?.message,
    },
    attempts,
  };
}
