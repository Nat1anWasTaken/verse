// TypeScript port of Lyricify Lyrics Helper Providers/Web/QQMusic/Api.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: only the search, song and lyric endpoints are ported (no albums,
// playlists or play links). Responses are returned as parsed JSON instead of
// typed models; `prop` reads them case-insensitively like Newtonsoft.
import { fromBase64Utf8 } from '../../../codecs/bytes.ts';
import { parseLyricDownloadResponse } from '../../decrypter/qrc-helper.ts';
import { type ApiContext, baseHeaders, parseJson, postFormAsync, postJsonAsync } from './base.ts';

const O = { refer: 'https://c.y.qq.com/' };
const SEARCH_URL = 'https://u6.y.qq.com/cgi-bin/musicu.fcg';
const SEARCH_MODULE = 'music.search.SearchCgiService';
const MOBILE_SEARCH_METHOD = 'DoSearchForQQMusicMobile';
const MOBILE_SEARCH_REQUEST_KEY = `${SEARCH_MODULE}.${MOBILE_SEARCH_METHOD}`;
// Android 20.8.5.8's protocol version, matching its UA and comm.
const MOBILE_CLIENT_VERSION = '20080508';

export type SearchType = 'SONG_ID' | 'ALBUM_ID' | 'PLAYLIST_ID';

export interface QqSong {
  id: string;
  mid: string;
  title: string;
  singer: { name: string }[];
  album: { title?: string; name?: string };
  interval: number;
  grp?: QqSong[];
}

/** `MusicFcgApiResult`, reduced to what the searcher reads. */
export interface MusicFcgApiResult {
  code?: number;
  req_1?: { code?: number; data?: { code?: number; body?: { song?: { list?: QqSong[] } } } };
}

/** `Search(keyword, searchType)`: the desktop search. */
export async function search(ctx: ApiContext, keyword: string, searchType: SearchType = 'SONG_ID'): Promise<MusicFcgApiResult | null> {
  // 0 song, 2 album, 1 singer, 3 playlist, 7 lyrics, 12 mv
  const type = searchType === 'ALBUM_ID' ? 2 : searchType === 'PLAYLIST_ID' ? 3 : 0;
  const data = {
    req_1: {
      method: 'DoSearchForQQMusicDesktop',
      module: SEARCH_MODULE,
      param: { num_per_page: '20', page_num: '1', query: keyword, search_type: type },
    },
  };
  return normalize(parseJson(await postJsonAsync(ctx.http, SEARCH_URL, O, data)));
}

/** `SearchMobile(keyword)` */
export async function searchMobile(ctx: ApiContext, keyword: string): Promise<MusicFcgApiResult | null> {
  const resp = await searchMobileAsync(ctx, keyword, 30);
  return parseMobileSearchResponse(resp, 'req_1');
}

async function searchMobileAsync(ctx: ApiContext, keyword: string, pageSize: number): Promise<string> {
  const data = {
    comm: {
      ct: '11',
      // Anonymous calls with ct=11 and cv together return nothing; send only the protocol version v.
      v: MOBILE_CLIENT_VERSION,
      tmeLoginType: '0',
      tmeLoginMethod: '0',
    },
    [MOBILE_SEARCH_REQUEST_KEY]: {
      module: SEARCH_MODULE,
      method: MOBILE_SEARCH_METHOD,
      param: {
        query: keyword,
        highlight: 1,
        // Without an official session or UI search context, use the original's empty branch.
        searchid: '',
        sub_searchid: 0,
        search_type: 0,
        nqc_flag: 0,
        sin: 0,
        // The official window is always sin + 30, independent of the page size.
        ein: 30,
        page_num: 1,
        num_per_page: pageSize,
        cat: 2,
        grp: 1,
        remoteplace: '',
        from: '',
        multi_zhida: 1,
        sem: 0,
        related_data: '',
        ambi_data: '',
      },
    },
  };
  // The original POSTs with this Content-Type; the body is still UTF-8 JSON.
  return ctx.http.text(SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': `QQMusic ${MOBILE_CLIENT_VERSION}(android)`,
      Accept: '*/*',
    },
    body: JSON.stringify(data),
  });
}

function parseMobileSearchResponse(response: string, requestKey: string): MusicFcgApiResult | null {
  const json = parseJson<any>(response);
  if (json?.[MOBILE_SEARCH_REQUEST_KEY] && typeof json[MOBILE_SEARCH_REQUEST_KEY] === 'object') {
    // The request uses the official full alias; expose it under the model's module path.
    json[requestKey] = json[MOBILE_SEARCH_REQUEST_KEY];
    delete json[MOBILE_SEARCH_REQUEST_KEY];
  }
  const songs = json?.[requestKey]?.data?.body?.item_song;
  if (Array.isArray(songs)) {
    for (const s of songs) removeSongHighlights(s);
    // Keep the public Song.List path, song fields and grp children.
    json[requestKey].data.body.song = { list: songs };
  }
  return normalize(json);
}

function removeSongHighlights(song: any) {
  removeSearchHighlights(song);
  if (song?.album) removeSearchHighlights(song.album);
  if (Array.isArray(song?.singer)) for (const s of song.singer) removeSearchHighlights(s);
  if (Array.isArray(song?.grp)) for (const g of song.grp) removeSongHighlights(g);
}

function removeSearchHighlights(item: any) {
  if (!item || typeof item !== 'object') return;
  for (const k of ['name', 'title', 'subtitle']) {
    // QQ Music's highlight markup is not track metadata; keep it out of matching.
    if (typeof item[k] === 'string') item[k] = item[k].replaceAll('<em>', '').replaceAll('</em>', '');
  }
}

/** Ids come back as numbers; the C# models hold strings. Titles may be `name` or `title`. */
function normalize(json: any): MusicFcgApiResult | null {
  const list = json?.req_1?.data?.body?.song?.list;
  const fix = (s: any): QqSong => ({
    ...s,
    id: s?.id == null ? '' : String(s.id),
    mid: s?.mid ?? '',
    title: s?.title ?? s?.name ?? '',
    singer: Array.isArray(s?.singer) ? s.singer : [],
    album: s?.album ?? {},
    interval: Number(s?.interval ?? 0),
    grp: Array.isArray(s?.grp) ? s.grp.map(fix) : undefined,
  });
  if (Array.isArray(list)) json.req_1.data.body.song.list = list.map(fix);
  return json ?? null;
}

const isNumber = (s: string) => /^\d+$/.test(s);

/** `ResolveRespJson`: unwrap JSONP without evaluating it. */
function resolveRespJson(callBackSign: string, val: string): string {
  if (!val.startsWith(callBackSign)) return '';
  const jsonStr = val.replaceAll(callBackSign + '(', '');
  return jsonStr.slice(0, -1);
}

/** `GetSong(id)`: id is a numeric song id or a song mid. */
export async function getSong(ctx: ApiContext, id: string): Promise<{ data?: { id: string; mid: string }[] } | null> {
  const callBack = 'getOneSongInfoCallback';
  const data = {
    [isNumber(id) ? 'songid' : 'songmid']: id,
    tpl: 'yqq_song_detail',
    format: 'jsonp',
    callback: callBack,
    g_tk: '5381',
    jsonpCallback: callBack,
    loginUin: '0',
    hostUin: '0',
    outCharset: 'utf8',
    notice: '0',
    platform: 'yqq',
    needNewCode: '0',
  };
  const resp = await postFormAsync(ctx.http, 'https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg', O, data);
  const json = parseJson<any>(resolveRespJson(callBack, resp));
  if (Array.isArray(json?.data)) json.data = json.data.map((d: any) => ({ ...d, id: String(d.id), mid: d.mid }));
  return json;
}

/** `GetLyric(songMid)`: line-synced LRC and its translation, base64-decoded. */
export async function getLyric(ctx: ApiContext, songMid: string): Promise<{ code?: number; lyric?: string; trans?: string } | null> {
  // C#: milliseconds since 1970-01-01 08:00 local time; the value is only a cache buster.
  const currentMillis = Date.now();
  const callBack = 'MusicJsonCallback_lrc';
  const data = {
    callback: 'MusicJsonCallback_lrc',
    pcachetime: String(currentMillis),
    songmid: songMid,
    g_tk: '5381',
    jsonpCallback: callBack,
    loginUin: '0',
    hostUin: '0',
    format: 'jsonp',
    inCharset: 'utf8',
    outCharset: 'utf8',
    notice: '0',
    platform: 'yqq',
    needNewCode: '0',
  };
  const resp = await postFormAsync(ctx.http, 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg', O, data);
  const result = parseJson<any>(resolveRespJson(callBack, resp));
  if (!result) return null;
  // `LyricResult.Decode()`
  if (result.lyric != null) result.lyric = fromBase64Utf8(result.lyric);
  if (result.trans != null) result.trans = fromBase64Utf8(result.trans);
  return result;
}

/** `GetLyricsAsync(id)`: the encrypted QRC (word-synced) lyrics for a numeric song id. */
export async function getLyricsAsync(ctx: ApiContext, id: string): Promise<{ lyrics: string; trans: string; roma: string } | null> {
  const resp = await postFormAsync(ctx.http, 'https://c.y.qq.com/qqmusic/fcgi-bin/lyric_download.fcg', O, {
    version: '15',
    miniversion: '82',
    lrctype: '4',
    musicid: id,
  });
  return parseLyricDownloadResponse(resp);
}

