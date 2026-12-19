// TypeScript port of Lyricify Lyrics Helper Searchers/*Searcher.cs and
// Searchers/*SearchResult.cs (Apache-2.0,
// https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: each searcher is an object of functions taking the app's
// ApiContext; search results are the shared `SearchResult` shape, with what
// each provider needs later (QQ's mid, KuGou's hash, LRCLIB's lyrics) in
// `data`. NetEase's `useNewSearchFirst` is module state, as the C# field
// lives as long as the singleton searcher.
import { MatchType, type SearcherName, type SearchResult, type TrackMultiArtistMetadata } from '../models/index.ts';
import type { ApiContext } from '../providers/web/base.ts';
import * as appleMusicApi from '../providers/web/applemusic.ts';
import * as kugouApi from '../providers/web/kugou.ts';
import * as lrclibApi from '../providers/web/lrclib.ts';
import * as musixmatchApi from '../providers/web/musixmatch.ts';
import * as neteaseApi from '../providers/web/netease.ts';
import * as qqMusicApi from '../providers/web/qqmusic.ts';
import * as sodaMusicApi from '../providers/web/sodamusic.ts';
import * as spotifyApi from '../providers/web/spotify.ts';
import { compareTrack } from './helpers/compare.ts';
import { toChineselizeArtists } from './helpers/artist.ts';
import { searchForResults } from './searcher.ts';
import { ProviderError } from '../../types.ts';

export interface Searcher {
  name: SearcherName;
  displayName: string;
  /** `SearchForResults(string searchString)` */
  searchByString(ctx: ApiContext, searchString: string): Promise<SearchResult[] | null>;
  /** `SearchForResults(ITrackMetadata track, bool fullSearch)` */
  search(ctx: ApiContext, track: TrackMultiArtistMetadata, fullSearch?: boolean): Promise<SearchResult[]>;
}

/** Only the app's own failures (auth, rate limits) escape; anything else means "no results", as in the C# catch blocks. */
function rethrowAppErrors(e: unknown): null {
  if (e instanceof ProviderError && (e.status === 'auth_required' || e.status === 'rate_limited')) throw e;
  if (e instanceof DOMException && e.name === 'AbortError') throw e;
  return null;
}

/** A searcher built on the base `Searcher` class. */
function base(name: SearcherName, displayName: string, searchByString: Searcher['searchByString']): Searcher {
  return {
    name,
    displayName,
    searchByString,
    search: (ctx, track, fullSearch = false) => searchForResults(track, (s) => searchByString(ctx, s), fullSearch),
  };
}

// QQMusicSearcher.cs / QQMusicSearchResult.cs
const qqResult = (song: qqMusicApi.QqSong): SearchResult => ({
  searcher: 'QQMusic',
  id: song.id,
  title: song.title,
  artists: song.singer.map((s) => s.name),
  album: song.album.title ?? song.album.name ?? '',
  durationMs: song.interval * 1000,
  data: { mid: song.mid },
});

function qqResults(result: qqMusicApi.MusicFcgApiResult | null): SearchResult[] | null {
  if (result?.code !== 0 || result.req_1?.code !== 0 || result.req_1.data?.code !== 0) return null;
  const results = result.req_1.data.body?.song?.list;
  if (!results) return null;
  const search: SearchResult[] = [];
  for (const track of results) {
    if (!track.id?.trim() || !track.mid?.trim()) return null;
    search.push(qqResult(track));
    for (const subTrack of track.grp ?? []) {
      if (!subTrack.id?.trim() || !subTrack.mid?.trim()) return null;
      search.push(qqResult(subTrack));
    }
  }
  return search;
}

export const qqMusic = base('QQMusic', 'QQ Music', async (ctx, searchString) => {
  try {
    let result = await qqMusicApi.searchMobile(ctx, searchString);
    // Not in the C#: QQ intermittently answers code 2001 for queries that work a
    // moment later (seen December 2026), so retry the mobile search once.
    if (result?.req_1?.code === 2001) {
      await new Promise((r) => setTimeout(r, 400));
      result = await qqMusicApi.searchMobile(ctx, searchString);
    }
    const search = qqResults(result);
    if (search?.length) return search;
  } catch (e) {
    // The mobile request, parsing or result failed: try the desktop search.
    rethrowAppErrors(e);
  }
  try {
    // Fall back once per keyword; other keywords are handled by the base searcher.
    return qqResults(await qqMusicApi.search(ctx, searchString, 'SONG_ID'));
  } catch (e) {
    return rethrowAppErrors(e);
  }
});

// NeteaseSearcher.cs / NeteaseSearchResult.cs
let useNewSearchFirst = false;
export const netease = base('Netease', 'Netease Cloud Music', async (ctx, searchString) => {
  let result: neteaseApi.SearchResult | null = null;
  const legacy = async () => {
    result = await neteaseApi.search(ctx, searchString, 'SONG_ID');
    if (result?.code === -460) throw new Error('-460');
  };
  if (useNewSearchFirst) {
    try {
      result = await neteaseApi.searchNew(ctx, searchString);
    } catch (e) {
      rethrowAppErrors(e);
      useNewSearchFirst = !useNewSearchFirst;
      try {
        await legacy();
      } catch (e2) {
        rethrowAppErrors(e2);
        useNewSearchFirst = !useNewSearchFirst;
      }
    }
  } else {
    try {
      await legacy();
    } catch (e) {
      rethrowAppErrors(e);
      useNewSearchFirst = !useNewSearchFirst;
      // The new interface also works from outside mainland China.
      try {
        result = await neteaseApi.searchNew(ctx, searchString);
      } catch (e2) {
        rethrowAppErrors(e2);
      }
    }
  }
  const songs = (result as neteaseApi.SearchResult | null)?.result?.songs;
  if (!songs) return null;
  return songs.map((song): SearchResult => ({
    searcher: 'Netease',
    id: song.id,
    title: song.name,
    artists: song.artists.map((s) => s.name),
    album: song.album?.name ?? '',
    durationMs: Math.trunc(song.duration),
  }));
});

// KugouSearcher.cs / KugouSearchResult.cs
const kugouResult = (song: kugouApi.KugouInfoItem): SearchResult => ({
  searcher: 'Kugou',
  id: song.hash,
  title: song.songname,
  artists: (song.singername ?? '').split('、'),
  // Very likely to contain a Chinese translated name.
  album: song.album_name,
  durationMs: song.duration * 1000,
  data: { hash: song.hash },
});

export const kugou = base('Kugou', 'Kugou Music', async (ctx, searchString) => {
  try {
    const results = (await kugouApi.getSearchSong(ctx, searchString))?.data?.info;
    if (!results) return null;
    const search: SearchResult[] = [];
    for (const track of results) {
      search.push(kugouResult(track));
      for (const sub of track.group ?? []) search.push(kugouResult(sub));
    }
    return search;
  } catch (e) {
    return rethrowAppErrors(e);
  }
});

// AppleMusicSearcher.cs / AppleMusicSearchResult.cs
function splitAppleArtists(artistName: string): string[] {
  // Split on every ", " …
  const parts = artistName
    .split(', ')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return [];
  // … then the last " & ".
  const last = parts[parts.length - 1];
  const ampIndex = last.lastIndexOf(' & ');
  if (ampIndex >= 0) {
    parts.pop();
    const left = last.slice(0, ampIndex).trim();
    const right = last.slice(ampIndex + 3).trim();
    if (left) parts.push(left);
    if (right) parts.push(right);
  }
  return parts;
}

export const appleMusic = base('AppleMusic', 'Apple Music', async (ctx, searchString) => {
  try {
    const songs = (await appleMusicApi.search(ctx, searchString, 20))?.results?.songs?.data;
    if (!songs?.length) return null;
    return songs.map((song): SearchResult => ({
      searcher: 'AppleMusic',
      id: song.id ?? '',
      title: song.attributes?.name ?? '',
      artists: song.attributes?.artistName?.trim() ? splitAppleArtists(song.attributes.artistName) : [],
      album: song.attributes?.albumName ?? '',
      durationMs: song.attributes?.durationInMillis ?? 0,
      isrc: song.attributes?.isrc,
    }));
  } catch (e) {
    return rethrowAppErrors(e);
  }
});

// LRCLIBSearcher.cs / LRCLIBSearchResult.cs
const lrclibResult = (item: lrclibApi.SearchResultItem): SearchResult => ({
  searcher: 'LRCLIB',
  id: String(item.id),
  title: item.trackName,
  artists: (item.artistName ?? '').split(/, | & | feat\. | ft\. /).filter(Boolean),
  album: item.albumName,
  durationMs: Math.trunc(item.duration * 1000),
  data: { item },
});

export const lrclib = base('LRCLIB', 'LRCLIB', async (ctx, searchString) => {
  try {
    // Guess title and artist from the search string ("Title Artist Album").
    const parts = searchString.split(' ').filter(Boolean);
    if (!parts.length) return null;
    let trackName = searchString;
    let artistName: string | null = null;
    // With several words: the first half is the title, the second the artist.
    if (parts.length >= 2) {
      const midPoint = Math.trunc(parts.length / 2);
      trackName = parts.slice(0, midPoint).join(' ');
      artistName = parts.slice(midPoint).join(' ');
    }
    // Search with the artist first, then by title alone.
    let results = await lrclibApi.search(ctx, trackName, artistName);
    if (!results?.length) results = await lrclibApi.search(ctx, searchString);
    if (!results?.length) return null;
    return results.map(lrclibResult);
  } catch (e) {
    return rethrowAppErrors(e);
  }
});

/**
 * Not in the C#: LRCLIB's structured search, as in "How the mobile app finds
 * lyrics" §1 (track_name and artist_name sent separately). The C# searcher
 * guesses the split from "Title Artist Album", which for many titles queries
 * the wrong words; it stays as the fallback.
 */
export async function lrclibStructured(ctx: ApiContext, track: TrackMultiArtistMetadata): Promise<SearchResult[]> {
  if (!track.title) return [];
  const items = await lrclibApi.search(ctx, track.title, track.artists[0] ?? null);
  const results = (items ?? []).map(lrclibResult);
  for (const r of results) r.matchType = compareTrack(track, r);
  return results.sort((x, y) => (y.matchType as number) - (x.matchType as number));
}

// SodaMusicSearcher.cs / SodaMusicSearchResult.cs
export const sodaMusic = base('SodaMusic', 'Soda Music', async (ctx, searchString) => {
  try {
    const result = await sodaMusicApi.search(ctx, searchString);
    const items = result?.result_groups?.filter((g) => g?.data).flatMap((g) => g.data!);
    if (!items) return null;
    const search: SearchResult[] = [];
    for (const item of items) {
      const track = item.entity?.track;
      if (item.meta?.item_type !== 'track' || !track) continue;
      search.push({
        searcher: 'SodaMusic',
        id: track.id,
        title: track.name,
        artists: (track.artists ?? []).map((a) => a.name),
        album: track.album?.name ?? '',
        durationMs: Math.trunc(track.duration),
      });
    }
    return search;
  } catch (e) {
    return rethrowAppErrors(e);
  }
});

// SpotifySearcher.cs / SpotifySearchResult.cs: not based on Searcher.
const spotifyResult = (t: spotifyApi.SpotifyTrackCandidate): SearchResult => ({
  searcher: 'Spotify',
  id: t.id ?? '',
  title: t.title ?? '',
  artists: t.artistName?.trim() ? toChineselizeArtists(t.artistName.split(', ').filter(Boolean)) : [],
  album: t.albumName ?? '',
  durationMs: t.durationMs ?? 0,
});

export const spotify: Searcher = {
  name: 'Spotify',
  displayName: 'Spotify',
  async searchByString(ctx, searchString) {
    try {
      const candidates = await spotifyApi.searchTrackCandidates(ctx, searchString, '', 20);
      return candidates.length ? candidates.map(spotifyResult) : null;
    } catch (e) {
      return rethrowAppErrors(e);
    }
  },
  async search(ctx, track) {
    try {
      const candidates = await spotifyApi.searchTrackCandidates(ctx, track.title ?? '', track.artists.join(', '), 20);
      const results = candidates.map(spotifyResult);
      for (const r of results) r.matchType = compareTrack(track, r);
      return results.sort((x, y) => (y.matchType as number) - (x.matchType as number));
    } catch (e) {
      rethrowAppErrors(e);
      return [];
    }
  },
};

// MusixmatchSearcher.cs / MusixmatchSearchResult.cs: not based on Searcher.
const musixmatchResult = (t: musixmatchApi.MxmTrack): SearchResult => ({
  searcher: 'Musixmatch',
  id: String(t.track_id),
  title: t.track_name,
  artists: (t.artist_name ?? '').split(/ feat\. | & /).filter(Boolean),
  album: t.album_name,
  durationMs: t.track_length * 1000,
  isrc: t.track_isrc,
  data: { vanityId: t.commontrack_vanity_id, instrumental: t.instrumental === 1 },
});

export const musixmatch: Searcher = {
  name: 'Musixmatch',
  displayName: 'Musixmatch',
  searchByString: async (ctx, searchString) => {
    const tracks = await musixmatchApi.searchTracksAsync(ctx, searchString, null, null, null);
    return tracks.map(musixmatchResult);
  },
  /** `SearchForResultsAsync(null, track, artist, durationMs)`, as the mobile app calls it. */
  async search(ctx, track) {
    const title = track.title ?? '';
    const artist = track.artists.join(', ');
    const tracks = await musixmatchApi.searchTracksAsync(
      ctx,
      null,
      title,
      artist,
      track.durationMs && track.durationMs > 0 ? Math.trunc(track.durationMs / 1000) : null,
    );
    const results = tracks.map(musixmatchResult);
    if (!title.trim()) return results;
    const metadata: TrackMultiArtistMetadata = {
      title,
      artists: artist ? artist.split(', ') : [],
      albumArtists: [],
      durationMs: track.durationMs,
    };
    for (const r of results) r.matchType = compareTrack(metadata, r);
    return results.sort((x, y) => (y.matchType as number) - (x.matchType as number));
  },
};

export const SEARCHER_BY_NAME: Record<SearcherName, Searcher> = {
  QQMusic: qqMusic,
  Netease: netease,
  Kugou: kugou,
  SodaMusic: sodaMusic,
  AppleMusic: appleMusic,
  Musixmatch: musixmatch,
  Spotify: spotify,
  LRCLIB: lrclib,
};

export { MatchType };
