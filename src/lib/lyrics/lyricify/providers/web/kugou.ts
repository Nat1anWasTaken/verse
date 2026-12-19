// TypeScript port of Lyricify Lyrics Helper Providers/Web/Kugou/Api.cs and
// Decrypter/Krc/Helper.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: `getLyrics` joins Krc.Helper's download with the decrypter.
// mobilecdn.kugou.com is plain HTTP (it has no HTTPS); the proxy fetches it.
import { decryptKrc } from '../../decrypter/krc.ts';
import { type ApiContext, parseJson } from './base.ts';

export interface KugouInfoItem {
  hash: string;
  songname: string;
  album_name: string;
  songname_original?: string;
  singername: string;
  duration: number;
  filename?: string;
  group?: KugouInfoItem[];
}

export interface SearchSongResponse {
  status?: number;
  errcode?: number;
  data?: { info?: KugouInfoItem[] };
}

export interface LyricsCandidate {
  id: string;
  accesskey: string;
  song?: string;
  singer?: string;
  duration?: number;
  krctype?: number;
  [k: string]: unknown;
}

export interface SearchLyricsResponse {
  status?: number;
  errcode?: number;
  errmsg?: string;
  candidates?: LyricsCandidate[];
}

// `HttpClient.GetStringAsync` sends no User-Agent or Referer.
const NONE = { headers: {} };

/** `GetSearchSong(keywords)`; the C# interpolates the keyword unescaped. */
export async function getSearchSong(ctx: ApiContext, keywords: string): Promise<SearchSongResponse | null> {
  const url = `http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${encodeURIComponent(keywords)}&page=1&pagesize=20&showtype=1`;
  return parseJson(await ctx.http.text(url, NONE));
}

/** `GetSearchLyrics(keywords, duration, hash)` */
export async function getSearchLyrics(
  ctx: ApiContext,
  keywords?: string | null,
  duration?: number | null,
  hash?: string | null,
): Promise<SearchLyricsResponse | null> {
  const durationPara = duration != null ? `&duration=${duration}` : '';
  const url = `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${encodeURIComponent(keywords ?? '')}${durationPara}&hash=${hash ?? ''}`;
  return parseJson(await ctx.http.text(url, NONE));
}

/** `Krc.Helper.GetEncryptedLyricsAsync(id, accessKey)` */
export async function getEncryptedLyrics(ctx: ApiContext, id: string, accessKey: string): Promise<string | null> {
  const json = await ctx.http.text(
    `https://lyrics.kugou.com/download?ver=1&client=pc&id=${id}&accesskey=${accessKey}&fmt=krc&charset=utf8`,
    NONE,
  );
  return parseJson<{ content?: string }>(json)?.content ?? null;
}

/** `Krc.Helper.GetLyricsAsync(id, accessKey)`: decrypted KRC text. */
export async function getLyrics(ctx: ApiContext, id: string, accessKey: string): Promise<string | null> {
  const encrypted = await getEncryptedLyrics(ctx, id, accessKey);
  return encrypted ? decryptKrc(encrypted) : null;
}
