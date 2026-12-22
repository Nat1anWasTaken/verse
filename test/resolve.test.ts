import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '../src/lib/lyrics/resolve.ts';
import { memoryStore } from '../src/lib/lyrics/store.ts';
import { type ProviderInfo, PROVIDERS, toMetadata } from '../src/lib/lyrics/providers.ts';
import type { SearchResult } from '../src/lib/lyrics/lyricify/models/index.ts';
import { compareTrack } from '../src/lib/lyrics/lyricify/searchers/helpers/compare.ts';
import type { Result, Sync, Track } from '../src/lib/lyrics/types.ts';

const track = { title: 'Song', artists: ['Artist'], durationMs: 200_000 };
const line = (text: string, translation?: string) => ({ startTime: 1, endTime: 2, text, syllables: [{ text, startTime: 1, endTime: 2 }], ...(translation ? { translation } : {}) });

/** A source that answers from the track's IDs, after `delay` ms, with a strong match. */
function source(id: string, status: Sync, translated: boolean, { delay = 0, match = 100 } = {}): ProviderInfo {
  const result: Result = { source: id, status, match, lyrics: { lines: [line('hello', translated ? '你好' : undefined)] } as any };
  return { id, name: id, lookup: () => new Promise((r) => setTimeout(() => r(result), delay)) } as ProviderInfo;
}

/** A source that finds `hits` by searching; each hit's `data` is the result its lyrics give. */
function searching(id: string, hits: (Partial<SearchResult> & { data: { status: Sync; translated?: boolean } })[], meta = toMetadata(lemon)): ProviderInfo {
  return {
    id,
    name: id,
    search: async () =>
      hits
        .map((h, i) => ({ searcher: 'Netease', id: `${id}${i}`, title: '', artists: [], ...h }) as SearchResult)
        .map((h) => ({ ...h, matchType: compareTrack(meta, h) }))
        .sort((a, b) => b.matchType - a.matchType),
    fetch: async (c) => {
      const d = c.data as { status: Sync; translated?: boolean };
      return { source: id, id: c.id, status: d.status, lyrics: { lines: [line('hello', d.translated ? '你好' : undefined)] } as any };
    },
  };
}
const lemon = { title: 'Lemon', artists: ['Kenshi Yonezu'], album: 'STRAY SHEEP', durationMs: 255_500 };
const best = { status: 'word', translated: true } as const;

const run = (providers: ProviderInfo[], o: { translations?: boolean; preferred?: 'word' | 'line'; track?: Track } = {}) =>
  resolve(o.track ?? track, {
    providers,
    configOf: () => ({}),
    storeOf: () => memoryStore(),
    transport: () => Promise.reject(new Error('no network in tests')),
    preferred: o.preferred ?? 'word',
    translations: o.translations,
  }).then((r) => r.result.source);

test('resolve: without the preference, the first strong word-synced source wins', async () => {
  assert.equal(await run([source('plain', 'word', false), source('zh', 'word', true)]), 'plain');
});

test('resolve: preferring translations skips a strong match without one', async () => {
  assert.equal(await run([source('plain', 'word', false), source('zh', 'word', true, { delay: 20 })], { translations: true }), 'zh');
});

test('resolve: preferring translations still accepts in source order', async () => {
  // The later source answers first, but the earlier one also has a translation.
  assert.equal(await run([source('a', 'word', true, { delay: 30 }), source('b', 'word', true)], { translations: true }), 'a');
});

test('resolve: with no translated lyrics anywhere, the usual choice is the fallback', async () => {
  assert.equal(await run([source('line', 'line', false), source('word', 'word', false)], { translations: true }), 'word');
});

test('resolve: as a fallback, a translation outranks timing but not a stronger match', async () => {
  // Word timing is wanted; nothing has both. The line-synced one with a translation is chosen…
  assert.equal(await run([source('word', 'word', false), source('zh', 'line', true)], { translations: true }), 'zh');
  // …but never a weaker match (a possibly wrong recording) for its translation.
  assert.equal(await run([source('word', 'word', false), source('zh', 'word', true, { match: 60 })], { translations: true }), 'word');
});

test('resolve: Apple Music TTML counts as translated when it has a translation with text', async () => {
  const ttml = '<tt><head><metadata><translations><translation xml:lang="zh-Hant"><text for="L1">你好</text></translation></translations></metadata></head><body/></tt>';
  const am = { id: 'am', name: 'am', lookup: async () => ({ source: 'am', status: 'word', match: 100, lyrics: ttml }) } as ProviderInfo;
  assert.equal(await run([source('plain', 'word', false), am], { translations: true }), 'am');
});

const wants = { translations: true, track: lemon };
const spotifySpelling = searching('exact', [{ title: 'Lemon', artists: ['Kenshi Yonezu'], album: 'STRAY SHEEP', durationMs: 255_500, data: { status: 'line' } }]);

test('resolve: an artist spelled in another script does not lose to a later, worse source', async () => {
  const a = searching('a', [{ title: 'Lemon', artists: ['米津玄師'], album: 'STRAY SHEEP', durationMs: 255_883, data: best }]);
  assert.equal(await run([a, spotifySpelling], wants), 'a');
});

test('resolve: another song from the same album is not trusted', async () => {
  const a = searching('a', [{ title: '感電', artists: ['Kenshi Yonezu'], album: 'STRAY SHEEP', durationMs: 255_883, data: best }]);
  assert.equal(await run([a, spotifySpelling], wants), 'exact');
});

test('resolve: a cover under another Latin name is not trusted', async () => {
  const a = searching('a', [{ title: 'Lemon', artists: ['Somebody Else'], album: 'STRAY SHEEP', durationMs: 255_883, data: best }]);
  assert.equal(await run([a, spotifySpelling], wants), 'exact');
});

test("resolve: within a source, the artist's own recording beats a better-timed cover", async () => {
  const both = searching('a', [
    { id: 'own', title: 'Lemon', artists: ['Kenshi Yonezu'], album: 'STRAY SHEEP', durationMs: 255_500, data: { status: 'line' } },
    { id: 'cover', title: 'Lemon', artists: ['翻唱歌手'], album: 'STRAY SHEEP', durationMs: 255_883, data: best },
  ]);
  const r = await resolve(lemon, { providers: [both], configOf: () => ({}), storeOf: () => memoryStore(), transport: () => Promise.reject(new Error('no network')), preferred: 'word', translations: true });
  assert.equal(r.result.id, 'own');
});

test('resolve: lyrics the Lyricify server finds by Spotify ID are a strong match', async () => {
  const lyricify = PROVIDERS.find((p) => p.id === 'lyricify')!;
  const body = JSON.stringify({ BasicLyrics: { Text: '[00:01.00]hello there\n[00:05.00]second line here\n[00:09.00]third line here' } });
  const r = await resolve({ ...track, spotifyId: 'abc' }, {
    providers: [lyricify, source('later', 'line', false)],
    configOf: () => ({ username: 'u' }),
    storeOf: () => memoryStore(),
    transport: async () => new Response(body),
    preferred: 'line',
  });
  assert.equal(r.result.source, 'lyricify');
});
