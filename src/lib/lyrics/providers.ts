// The lyric sources the app can use, in their default order.
//
// Each entry joins a ported Lyricify searcher (search + match ranking), its
// web API (download) and its parser, following "How the mobile app finds
// lyrics" (Lyricify Mobile 1.6.2): search, then fetch up to three distinct
// candidates that match well enough, keeping the best fallback.
//
// To add a provider, append a `ProviderInfo` here (and add its hosts to
// `server/proxy.js`). Implement `lookup` if the track's own IDs are enough,
// and/or `search` + `fetch`.
import { toSyncedLyrics } from './convert.ts';
import { withTranslations } from './translations.ts';
import type { LyricsData, SearchResult, TrackMultiArtistMetadata } from './lyricify/models/index.ts';
import { MatchType } from './lyricify/models/index.ts';
import * as parseHelper from './lyricify/helpers/parse.ts';
import { checkInfoLines } from './lyricify/helpers/optimization/info-lines.ts';
import * as krcParser from './lyricify/parsers/krc.ts';
import * as lrcParser from './lyricify/parsers/lrc.ts';
import * as musixmatchParser from './lyricify/parsers/musixmatch.ts';
import * as qrcParser from './lyricify/parsers/qrc.ts';
import * as spotifyParser from './lyricify/parsers/spotify.ts';
import * as yrcParser from './lyricify/parsers/yrc.ts';
import * as appleMusicApi from './lyricify/providers/web/applemusic.ts';
import { parseJson, prop } from './lyricify/providers/web/base.ts';
import * as kugouApi from './lyricify/providers/web/kugou.ts';
import * as musixmatchApi from './lyricify/providers/web/musixmatch.ts';
import * as neteaseApi from './lyricify/providers/web/netease.ts';
import * as qqMusicApi from './lyricify/providers/web/qqmusic.ts';
import * as sodaMusicApi from './lyricify/providers/web/sodamusic.ts';
import * as spotifyApi from './lyricify/providers/web/spotify.ts';
import { lrclibStructured, SEARCHER_BY_NAME, type Searcher } from './lyricify/searchers/index.ts';
import { base64Utf8 } from './codecs/bytes.ts';
import { type Context, type Provider, ProviderError, type Result, type SettingField, type Track } from './types.ts';

export interface ProviderInfo extends Provider {
  /** Off until the user turns it on. */
  defaultDisabled?: boolean;
}

/** Spotify suffixes that name a release, not a different recording ("- 2011 Remaster"). */
const RELEASE_SUFFIX =
  /\s+-\s+(?:\d{4}\s+)?(?:(?:digital(?:ly)?\s+)?remaster(?:ed)?(?:\s+\d{4})?(?:\s+version)?|mono|stereo|single version|radio edit|album version|original mix|bonus track|explicit|clean|\d{4}\s+mix)$/i;

/** The track as Lyricify's searchers expect it. */
export function toMetadata(track: Track): TrackMultiArtistMetadata {
  return {
    title: track.title.replace(RELEASE_SUFFIX, '').trim(),
    artists: track.artists,
    album: track.album
      ?.replace(RELEASE_SUFFIX, '')
      .replace(/\s*[([](?:\d{4}\s+)?(?:deluxe|remaster(?:ed)?|expanded|anniversary)[^)\]]*[)\]]$/i, '')
      .trim(),
    albumArtists: [],
    durationMs: track.durationMs,
    isrc: track.isrc,
  };
}

/** Drop credit and "Title - Artist" lines (Lyricify's InfoLines check). */
function withoutInfoLines(data: LyricsData, track: Track): LyricsData {
  if (!data.lines?.length) return data;
  const flags = checkInfoLines(data.lines, toMetadata(track));
  const lines = data.lines.filter((_, i) => !flags[i]);
  return lines.length ? { ...data, lines } : data;
}

/** A parsed `LyricsData` as a `Result`, or a parse error. */
function fromData(source: string, id: string, data: LyricsData | null | undefined, track: Track, attribution?: string): Result {
  const converted = data ? toSyncedLyrics(withoutInfoLines(data, track)) : null;
  if (!converted) return { source, id, status: 'parse_error', message: 'no usable lines' };
  return { source, id, status: converted.sync, lyrics: converted.lyrics, text: converted.text, attribution };
}

/** Try parsers in turn; the first with usable lines wins. */
function firstUsable(source: string, id: string, track: Track, attempts: (() => LyricsData | null | undefined)[]): Result {
  let last: Result = { source, id, status: 'no_match', message: 'no lyrics' };
  for (const attempt of attempts) {
    let data: LyricsData | null | undefined;
    try {
      data = attempt();
    } catch {
      continue;
    }
    const r = fromData(source, id, data, track);
    if (r.status === 'word' || r.status === 'line') return r;
    if (r.status === 'plain' && last.status !== 'plain') last = r;
  }
  return last;
}

const nonEmpty = (s: string | null | undefined): s is string => !!s && s.trim().length > 0;

/** `search` for providers backed by a ported searcher; the C# retry with a full search included. */
function searchWith(searcher: Searcher) {
  return async (track: Track, ctx: Context): Promise<SearchResult[]> => {
    const meta = toMetadata(track);
    let results = await searcher.search(ctx, meta);
    // `Searcher.SearchForResult(track, minimumMatch)`: retry with a full search when the best is weak.
    if (!results.length || (results[0].matchType ?? MatchType.NoMatch) < MatchType.Medium) {
      const full = await searcher.search(ctx, meta, true);
      if (full.length) results = full;
    }
    return results;
  };
}

const appleMusic: ProviderInfo = {
  id: 'applemusic',
  name: 'Apple Music',
  description: 'Word-synced lyrics with duets and background vocals. Needs your Apple Music media user token.',
  timing: 'word',
  translations: true,
  settings: [
    {
      key: 'mediaUserToken',
      label: 'Media user token',
      secret: true,
      help: 'On music.apple.com, signed in: DevTools → Application → Cookies → media-user-token.',
    },
  ],
  isConfigured: (c) => nonEmpty(c.mediaUserToken),
  search: searchWith(SEARCHER_BY_NAME.AppleMusic),
  async fetch(c, track, ctx) {
    const ttml = await appleMusicApi.getLyrics(ctx, c.id);
    if (!ttml) return { source: 'applemusic', id: c.id, status: 'unavailable', message: 'no timed lyrics in this storefront' };
    // <am-lyrics> reads Apple's TTML itself (agents, background vocals, transliterations, translations).
    const word = /itunes:timing="Word"/i.test(ttml) || /<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?<span\b[^>]*\bbegin=/.test(ttml);
    return { source: 'applemusic', id: c.id, status: word ? 'word' : 'line', lyrics: ttml };
  },
};

const qqMusic: ProviderInfo = {
  id: 'qqmusic',
  name: 'QQ Music',
  description: 'QQ 音樂. Word-synced QRC, with a line-synced fallback, and Chinese translations. No account needed.',
  timing: 'word',
  translations: true,
  search: searchWith(SEARCHER_BY_NAME.QQMusic),
  async fetch(c, track, ctx) {
    const mid = (c.data as { mid?: string } | undefined)?.mid;
    const qrc = await qqMusicApi.getLyricsAsync(ctx, c.id).catch(() => null);
    const attempts: (() => LyricsData | null)[] = [];
    // The translation is an LRC timed like the lyrics' lines.
    if (nonEmpty(qrc?.lyrics))
      attempts.push(() =>
        withTranslations(qrc!.lyrics.includes('(') ? qrcParser.parse(qrc!.lyrics) : lrcParser.parse(qrc!.lyrics), qrc!.trans),
      );
    const first = firstUsable('qqmusic', c.id, track, attempts);
    if (first.status === 'word' || first.status === 'line' || !mid) return first;
    // Line fallback: fcg_query_lyric_new (base64 LRC).
    const lrc = await qqMusicApi.getLyric(ctx, mid);
    return firstUsable(
      'qqmusic',
      c.id,
      track,
      nonEmpty(lrc?.lyric) ? [() => withTranslations(lrcParser.parse(lrc!.lyric!), lrc!.trans)] : [],
    );
  },
};

const netease: ProviderInfo = {
  id: 'netease',
  name: 'NetEase Cloud Music',
  description: '網易雲音樂. Word-synced YRC when available, otherwise LRC, and Chinese translations. No account needed.',
  timing: 'word',
  translations: true,
  search: searchWith(SEARCHER_BY_NAME.Netease),
  async fetch(c, track, ctx) {
    const r = await neteaseApi.getLyric(ctx, c.id);
    if (!r) return { source: 'netease', id: c.id, status: 'parse_error' };
    if (r.pureMusic) return { source: 'netease', id: c.id, status: 'instrumental' };
    if (r.nolyric || r.uncollected) return { source: 'netease', id: c.id, status: 'unavailable', message: 'no lyrics for this song' };
    const attempts: (() => LyricsData | null)[] = [];
    // Translations are LRCs: `ytlrc` comes with the YRC, `tlyric` with the LRC. Either is matched by time.
    if (nonEmpty(r.yrc?.lyric)) attempts.push(() => withTranslations(yrcParser.parse(r.yrc!.lyric!), r.ytlrc?.lyric || r.tlyric?.lyric));
    if (nonEmpty(r.lrc?.lyric)) attempts.push(() => withTranslations(lrcParser.parse(r.lrc!.lyric!), r.tlyric?.lyric));
    return firstUsable('netease', c.id, track, attempts);
  },
};

const kugou: ProviderInfo = {
  id: 'kugou',
  name: 'KuGou Music',
  description: '酷狗音樂. Word-synced KRC, with Chinese translations when it has them. No account needed.',
  timing: 'word',
  translations: true,
  search: searchWith(SEARCHER_BY_NAME.Kugou),
  async fetch(c, track, ctx) {
    const hash = (c.data as { hash?: string } | undefined)?.hash ?? c.id;
    // The mobile app passes no keyword and no duration, only the hash.
    const candidates = (await kugouApi.getSearchLyrics(ctx, null, null, hash))?.candidates;
    if (!candidates?.length) return { source: 'kugou', id: c.id, status: 'unavailable', message: 'no lyric candidates' };
    // id and accesskey always come from the same candidate.
    const { id, accesskey } = candidates[0];
    const krc = await kugouApi.getLyrics(ctx, String(id), accesskey);
    return firstUsable('kugou', c.id, track, nonEmpty(krc) ? [() => krcParser.parse(krc!)] : []);
  },
};

const musixmatch: ProviderInfo = {
  id: 'musixmatch',
  name: 'Musixmatch',
  description: 'Word-synced RichSync, synced subtitles or plain lyrics. Gets an anonymous token by itself; often rate-limited.',
  timing: 'word',
  settings: [
    { key: 'userToken', label: 'User token (optional)', secret: true, help: 'Leave empty to request one automatically.' },
    { key: 'profile', label: 'API profile', placeholder: 'android', help: '"android" (default) or "desktop".' },
  ],
  search: searchWith(SEARCHER_BY_NAME.Musixmatch),
  async fetch(c, track, ctx) {
    const meta = c.data as { vanityId?: string; instrumental?: boolean } | undefined;
    if (meta?.instrumental) return { source: 'musixmatch', id: c.id, status: 'instrumental' };
    const raw = await musixmatchApi.getFullLyricsRaw(ctx, c.id, meta?.vanityId);
    if (!raw) return { source: 'musixmatch', id: c.id, status: 'unavailable', message: 'no lyrics' };
    return fromData('musixmatch', c.id, musixmatchParser.parse(raw), track);
  },
};

const spotify: ProviderInfo = {
  id: 'spotify',
  name: 'Spotify',
  description: "Spotify's own lyrics (usually from Musixmatch). Needs your sp_dc cookie.",
  timing: 'word',
  settings: [
    {
      key: 'spDc',
      label: 'sp_dc cookie',
      secret: true,
      help: 'On open.spotify.com, signed in: DevTools → Application → Cookies → sp_dc.',
    },
  ],
  isConfigured: (c) => nonEmpty(c.spDc),
  async lookup(track, ctx) {
    if (!track.spotifyId) return null;
    const raw = await spotifyApi.getLyrics(ctx, track.spotifyId);
    const json = parseJson<any>(raw);
    const r = fromData('spotify', track.spotifyId, spotifyParser.parse(raw), track, json?.lyrics?.providerDisplayName);
    return { ...r, match: 1 };
  },
  search: searchWith(SEARCHER_BY_NAME.Spotify),
  async fetch(c, track, ctx) {
    const raw = await spotifyApi.getLyrics(ctx, c.id);
    return fromData('spotify', c.id, spotifyParser.parse(raw), track, parseJson<any>(raw)?.lyrics?.providerDisplayName);
  },
};

const lrclib: ProviderInfo = {
  id: 'lrclib',
  name: 'LRCLIB',
  description: 'Open, community lyrics database. Line-synced. Works without the proxy.',
  timing: 'line',
  async search(track, ctx) {
    const structured = await lrclibStructured(ctx, toMetadata(track)).catch(() => []);
    if ((structured[0]?.matchType ?? MatchType.NoMatch) >= MatchType.Medium) return structured;
    return searchWith(SEARCHER_BY_NAME.LRCLIB)(track, ctx);
  },
  async fetch(c, track) {
    const item = (c.data as { item?: any } | undefined)?.item;
    if (!item) return { source: 'lrclib', id: c.id, status: 'no_match' };
    if (item.instrumental) return { source: 'lrclib', id: c.id, status: 'instrumental' };
    const attempts: (() => LyricsData | null)[] = [];
    if (nonEmpty(item.syncedLyrics)) attempts.push(() => lrcParser.parse(item.syncedLyrics));
    if (nonEmpty(item.plainLyrics)) attempts.push(() => parseHelper.parseLyrics(item.plainLyrics));
    return firstUsable('lrclib', c.id, track, attempts);
  },
};

const sodaMusic: ProviderInfo = {
  id: 'sodamusic',
  name: 'Soda Music',
  description: "汽水音樂. Only answers from mainland China; not in the mobile app's source list.",
  timing: 'word',
  defaultDisabled: true,
  search: searchWith(SEARCHER_BY_NAME.SodaMusic),
  async fetch(c, track, ctx) {
    const detail = await sodaMusicApi.getDetail(ctx, c.id);
    const content = detail?.lyric?.content;
    if (!nonEmpty(content)) return { source: 'sodamusic', id: c.id, status: 'unavailable' };
    // Inspect the content before choosing a parser.
    return firstUsable('sodamusic', c.id, track, [() => parseHelper.parseLyrics(content)]);
  },
};

/**
 * Lyricify's own server, for Spotify playback (§8 of the guide). The mobile
 * app asks it first unless syllable mode is on. Third-party clients may be
 * refused (it answered 403 to an unregistered username in December 2026), in
 * which case the other providers take over.
 */
const lyricifyServer: ProviderInfo = {
  id: 'lyricify',
  name: 'Lyricify server',
  description: "Lyricify's lyrics server, for Spotify tracks. May refuse clients other than Lyricify.",
  timing: 'word',
  settings: [{ key: 'username', label: 'Username (optional)', help: 'Defaults to your Spotify user id.' }],
  appliesTo: (t) => !!(t.spotifyId || (t.isLocal && t.spotifyUri)),
  async lookup(track, ctx) {
    const username = ctx.config.username?.trim() || ctx.spotifyUser;
    if (!username) throw new ProviderError('auth_required', 'no Spotify username yet');
    const params = new URLSearchParams({ username });
    // Only the identifiers are base64; URLSearchParams percent-encodes "=", "+" and "/".
    if (track.isLocal && track.spotifyUri) params.set('uri', base64Utf8(track.spotifyUri));
    else if (track.spotifyId) {
      params.set('id', base64Utf8(track.spotifyId));
      if (track.isrc) params.set('isrc', base64Utf8(track.isrc));
    } else return null;
    const res = await ctx.http.json<any>(`https://api.lyricify.app/lyrics/get/mobile/new?${params}`);
    if (!res) return null;
    if (prop(res, 'IsInstrumental') === true) return { source: 'lyricify', status: 'instrumental', match: 1 };
    const basic = prop(res, 'BasicLyrics');
    const text: string | undefined = prop(basic, 'Text') ?? prop(res, 'Text');
    // No text: continue with the other providers.
    if (!nonEmpty(text)) return null;
    const data = parseHelper.parseLyrics(text);
    const r = fromData('lyricify', track.spotifyId ?? track.spotifyUri ?? '', data, track);
    // A format this client can't read is a recoverable failure, not "no lyrics".
    return r.status === 'parse_error' ? null : { ...r, match: 1 };
  },
};

export const PROVIDERS: ProviderInfo[] = [lyricifyServer, appleMusic, qqMusic, netease, kugou, musixmatch, spotify, lrclib, sodaMusic];

export type { SettingField };
