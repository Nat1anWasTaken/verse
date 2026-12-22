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
//
// One addition: with `translations`, "what was asked" also means lyrics that
// came with line translations, so a strong match without them is only kept as
// a fallback, the way line timing is when word timing is preferred.
//
// Another: a hit whose artist is only spelled differently counts as strong
// when its other fields agree (trust.ts), so that it isn't passed over for a
// later source with worse lyrics but the same spelling.
import { hasTranslation } from './chinese.ts';
import { createHttp, type Transport } from './http.ts';
import { MatchType } from './lyricify/models/index.ts';
import { type ProviderInfo, toMetadata } from './providers.ts';
import { sameRecording } from './trust.ts';
import { type Context, ProviderError, type Result, type Status, type Store, type Track } from './types.ts';

export interface ResolveOptions {
  providers: ProviderInfo[];
  configOf: (id: string) => Record<string, string>;
  storeOf: (id: string) => Store;
  transport: Transport;
  preferred: 'word' | 'line';
  /** Keep looking for lyrics with line translations; those without are kept as a fallback. */
  translations?: boolean;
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
type Wants = Pick<ResolveOptions, 'preferred' | 'translations'>;
/** Surely the right recording: a strong match, or a trusted one. */
const sure = (r: Result, strong: number) => !!r.trusted || (r.match ?? 0) >= strong;
const translated = (r: Result) => hasTranslation(r.lyrics);
/** Has what was asked for: the preferred timing, and a translation when one is wanted. */
const satisfies = (r: Result, w: Wants) => (RANK[r.status] ?? 0) >= RANK[w.preferred]! && (!w.translations || translated(r));

/**
 * Better fallback: stronger match first, then (when wanted) having a translation,
 * then better timing, then earlier provider (stable sort). A wrong recording never
 * wins on a translation; among right ones, asking for translations outranks timing.
 */
function better(a: Result | undefined, b: Result, strong: number, w: Wants): Result {
  if (!a) return b;
  const tier = (r: Result) => (sure(r, strong) ? 2 : 1);
  if (tier(b) !== tier(a)) return tier(b) > tier(a) ? b : a;
  if (w.translations && translated(a) !== translated(b)) return translated(b) ? b : a;
  if ((RANK[b.status] ?? 0) !== (RANK[a.status] ?? 0)) return (RANK[b.status] ?? 0) > (RANK[a.status] ?? 0) ? b : a;
  return a;
}

function failure(source: string, e: unknown): Result {
  if (e instanceof ProviderError) return { source, status: e.status, message: e.message };
  return { source, status: 'transport_error', message: e instanceof Error ? e.message : String(e) };
}

/** One provider's best answer for the track. */
export async function runProvider(p: ProviderInfo, track: Track, ctx: Context, o: Pick<ResolveOptions, 'preferred' | 'translations' | 'minimumMatch' | 'strongMatch'>): Promise<Result> {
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
  if (!eligible.length) return { source: p.id, status: 'no_match', message: hits.length ? 'no candidate matched well enough' : 'no search results' };
  // Trust stands in for a strong match only when this source has none: next to
  // the artist's own recording, a hit under another name is a cover.
  const exact = eligible.some((h) => (h.matchType ?? 0) >= strong);
  const meta = toMetadata(track);
  let best: Result | undefined;
  for (const c of eligible) {
    const trusted = !exact && sameRecording(meta, c);
    let r: Result;
    try {
      r = { ...(await p.fetch(c, track, ctx)), source: p.id, match: c.matchType, ...(trusted ? { trusted } : {}) };
    } catch (e) {
      if (ctx.signal.aborted) throw e;
      fail = failure(p.id, e);
      continue;
    }
    const isStrong = sure(r, strong);
    if (r.status === 'instrumental' && isStrong) return r;
    if (usable(r)) {
      if (isStrong && satisfies(r, o)) return r;
      best = better(best, r, strong, o);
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
    .map((p) => ({ source: p.id, status: p.appliesTo?.(track) === false ? 'unavailable' : 'auth_required', message: p.appliesTo?.(track) === false ? 'not for this track' : 'not set up' }));

  const tasks = active.map((p) => {
    const ctx: Context = { http, signal, config: o.configOf(p.id), store: o.storeOf(p.id), spotifyUser: o.spotifyUser };
    const run = runProvider(p, track, ctx, o).catch((e): Result => failure(p.id, e));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<Result>((r) => (timer = setTimeout(() => r({ source: p.id, status: 'transport_error', message: 'timed out' }), timeout)));
    return Promise.race([run, timedOut]).then((r) => {
      clearTimeout(timer);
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
      const isStrong = sure(r, strong);
      if ((r.status === 'instrumental' && isStrong) || (usable(r) && isStrong && satisfies(r, o))) return { result: r, attempts };
      if (usable(r)) fallback = better(fallback, r, strong, o);
    }
  } finally {
    controller.abort();
  }
  if (fallback) return { result: fallback, attempts };
  // The most informative failure: something was found but unusable > needs setup > nothing.
  const order: Status[] = ['parse_error', 'rate_limited', 'transport_error', 'unavailable', 'no_match', 'auth_required'];
  const worst = [...attempts].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0];
  return { result: { source: worst?.source ?? '', status: worst?.status === 'auth_required' ? 'no_match' : (worst?.status ?? 'no_match'), message: worst?.message }, attempts };
}
