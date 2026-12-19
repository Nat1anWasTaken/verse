// TypeScript port of Lyricify Lyrics Helper Providers/Web/Netease/Api.cs and
// EapiHelper.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: only search and lyrics are ported. The weapi envelope lives in
// ./netease-crypto.ts. `getLyric` also sends `yv: "-1"`: without it the weapi
// lyric endpoint no longer returns word-synced YRC (checked December 2026).
// The legacy `api/search/get/web` now answers with code -460, which the
// searcher already treats as failure before falling back to the EAPI search.
import { toHex, utf8 } from '../../../codecs/bytes.ts';
import { md5 } from '../../../codecs/md5.ts';
import { aesEcbEncrypt } from '../../../codecs/aes-ecb.ts';
import { form } from '../../../http.ts';
import { type ApiContext, COOKIE, baseHeaders, getAsync, parseJson } from './base.ts';
import { weapi } from './netease-crypto.ts';

const O = { refer: 'https://music.163.com/', cookie: COOKIE };

export type SearchType = 'SONG_ID' | 'ALBUM_ID' | 'PLAYLIST_ID';

export interface NeteaseSong {
  id: string;
  name: string;
  artists: { name: string }[];
  album: { name: string };
  duration: number;
}

export interface SearchResult {
  code?: number;
  needLogin?: boolean;
  result?: { songs?: NeteaseSong[] };
}

export interface LyricResult {
  code?: number;
  nolyric?: boolean;
  uncollected?: boolean;
  pureMusic?: boolean;
  lrc?: { lyric?: string };
  klyric?: { lyric?: string };
  tlyric?: { lyric?: string };
  romalrc?: { lyric?: string };
  yrc?: { lyric?: string };
  ytlrc?: { lyric?: string };
  yromalrc?: { lyric?: string };
}

/** Old (`artists`, `album`, `duration`) and new (`ar`, `al`, `dt`) song shapes, ids as strings. */
function normalizeSongs(json: any): SearchResult | null {
  const songs = json?.result?.songs;
  if (Array.isArray(songs)) {
    json.result.songs = songs.map((s: any): NeteaseSong => ({
      ...s,
      id: String(s.id),
      name: s.name ?? '',
      artists: s.artists ?? s.ar ?? [],
      album: s.album ?? s.al ?? { name: '' },
      duration: Number(s.duration ?? s.dt ?? 0),
    }));
  }
  return json ?? null;
}

const searchTypeCode = (t: SearchType) => (t === 'ALBUM_ID' ? '10' : t === 'PLAYLIST_ID' ? '1000' : '1');

/** `Search(keyword, searchType)`: the legacy web search. */
export async function search(ctx: ApiContext, keyword: string, searchType: SearchType = 'SONG_ID'): Promise<SearchResult | null> {
  // 1 song, 10 album, 100 artist, 1000 playlist, 1002 user, 1004 MV, 1006 lyrics, 1009 radio, 1014 video, 1018 all, 2000 voice
  const url = `http://music.163.com/api/search/get/web?csrf_token=hlpretag=&hlposttag=&s=${encodeURIComponent(keyword)}&type=${searchTypeCode(searchType)}&offset=0&total=true&limit=20`;
  const json = parseJson<any>(await getAsync(ctx.http, url, O));
  // With code -460 `result` is an encrypted string, not an object.
  if (json && typeof json.result === 'string') return { code: json.code, result: {} };
  return normalizeSongs(json);
}

/** `SearchNew(keyword)`: the EAPI cloud search. */
export async function searchNew(ctx: ApiContext, keyword: string): Promise<SearchResult | null> {
  const data: Record<string, string> = { s: keyword, type: '1', limit: '30', offset: '0', total: 'true' };
  const raw = await eapiPostAsync(ctx, 'https://interface.music.163.com/eapi/cloudsearch/pc', data);
  const eapiResult = normalizeSongs(parseJson(raw));
  if (!eapiResult) return null;
  return { code: eapiResult.code, needLogin: eapiResult.needLogin, result: eapiResult.result };
}

/** `GetLyric(songId)`: weapi lyrics (LRC, translation, romanization and, with yv, YRC). */
export async function getLyric(ctx: ApiContext, songId: string): Promise<LyricResult | null> {
  const data = { id: songId, os: 'pc', lv: '-1', kv: '-1', tv: '-1', rv: '-1', yv: '-1', csrf_token: '' };
  return parseJson(await postWeapi(ctx, 'https://music.163.com/weapi/song/lyric?csrf_token=', data));
}

/** `GetLyricNew(songId)`: EAPI lyrics including word-synced YRC. */
export async function getLyricNew(ctx: ApiContext, songId: string): Promise<LyricResult | null> {
  const data = { id: songId, cp: 'false', lv: '0', kv: '0', tv: '0', rv: '0', yv: '0', ytv: '0', yrv: '0', csrf_token: '' };
  return parseJson(await eapiPostAsync(ctx, 'https://interface3.music.163.com/eapi/song/lyric/v1', data));
}

/** `PostAsync(url, Prepare(json))` */
async function postWeapi(ctx: ApiContext, url: string, data: unknown): Promise<string> {
  return ctx.http.text(url, {
    method: 'POST',
    headers: { ...baseHeaders(O), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form(await weapi(data)),
  });
}

// EapiHelper.cs
const EAPI_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 9; PCT-AL10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/70.0.3538.64 HuaweiBrowser/10.0.3.311 Mobile Safari/537.36';
const EAPI_KEY = utf8('e82ckenh8dichen8');

/** `EapiHelper.PostAsync` */
async function eapiPostAsync(ctx: ApiContext, url: string, data: Record<string, string>): Promise<string> {
  const header: Record<string, string> = {
    __csrf: '',
    appver: '8.0.0',
    buildver: String(Math.floor(Date.now() / 1000)),
    channel: '',
    deviceId: '',
    mobilename: '',
    resolution: '1920x1080',
    os: 'android',
    osver: '',
    requestId: `${Date.now()}_${String(Math.floor(Math.random() * 1000)).padStart(4, '0')}`,
    versioncode: '140',
    MUSIC_U: '',
  };
  const headers = {
    'User-Agent': EAPI_USER_AGENT,
    Referer: 'https://music.163.com/',
    Cookie: Object.entries(header)
      .map(([k, v]) => `${k}=${v}`)
      .join('; '),
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  const body = { ...data, header: JSON.stringify(header) };
  const data2 = await eapi(url, body);
  return ctx.http.text(url.replace(/\w*api/, 'eapi'), { method: 'POST', headers, body: form(data2) });
}

/** `EapiHelper.EApi` */
async function eapi(url: string, object: unknown): Promise<{ params: string }> {
  url = url.replace('https://interface3.music.163.com/e', '/').replace('https://interface.music.163.com/e', '/');
  const text = JSON.stringify(object);
  const message = `nobody${url}use${text}md5forencrypt`;
  const digest = toHex(md5(utf8(message)));
  const data = `${url}-36cd479b6b5-${text}-36cd479b6b5-${digest}`;
  return { params: toHex(await aesEcbEncrypt(utf8(data), EAPI_KEY), true) };
}
