// TypeScript port of Lyricify Lyrics Helper Providers/Web/LRCLIB/Api.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: requests are marked `direct`, since LRCLIB allows browser (CORS)
// requests; the proxy is only a fallback. Browsers don't let a page set
// User-Agent, so there LRCLIB sees the browser's.
import { type ApiContext, parseJson } from './base.ts';

const BASE_URL = 'https://lrclib.net/api';
const O = { direct: true, headers: { 'User-Agent': 'Lyricify-Lyrics-Helper (https://github.com/WXRIW/Lyricify-Lyrics-Helper)' } };

export interface SearchResultItem {
  id: number;
  name?: string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}
export type GetLyricResult = SearchResultItem;

async function get<T>(ctx: ApiContext, url: string): Promise<T | null> {
  try {
    return parseJson<T>(await ctx.http.text(url, O));
  } catch {
    return null;
  }
}

/** `Search(trackName, artistName, albumName, duration)` */
export function search(
  ctx: ApiContext,
  trackName: string,
  artistName?: string | null,
  albumName?: string | null,
  duration?: number | null,
) {
  let url = `${BASE_URL}/search?track_name=${encodeURIComponent(trackName)}`;
  if (artistName) url += `&artist_name=${encodeURIComponent(artistName)}`;
  if (albumName) url += `&album_name=${encodeURIComponent(albumName)}`;
  if (duration != null) url += `&duration=${duration}`;
  return get<SearchResultItem[]>(ctx, url);
}

/** `Get(trackName, artistName, albumName, duration)` */
export function getLyrics(ctx: ApiContext, trackName: string, artistName: string, albumName?: string | null, duration?: number | null) {
  let url = `${BASE_URL}/get?track_name=${encodeURIComponent(trackName)}&artist_name=${encodeURIComponent(artistName)}`;
  if (albumName) url += `&album_name=${encodeURIComponent(albumName)}`;
  if (duration != null) url += `&duration=${duration}`;
  return get<GetLyricResult>(ctx, url);
}

/** `GetById(id)` */
export const getById = (ctx: ApiContext, id: number | string) => get<GetLyricResult>(ctx, `${BASE_URL}/get/${id}`);
