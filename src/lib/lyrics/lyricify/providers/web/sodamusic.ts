// TypeScript port of Lyricify Lyrics Helper Providers/Web/SodaMusic/Api.cs and
// Response.cs (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper).
// See ../../NOTICE.md.
// Changes: none in behaviour. Note: from outside mainland China the search
// endpoint answers 200 with an empty body (checked December 2026), so this
// provider is off by default in the app.
import { type ApiContext, parseJson } from './base.ts';

const SEARCH_USER_AGENT = 'com.luna.music/100198030 (Linux; U; Android 15; zh_CN_#Hans; ABR-AL80; Build/V417IR;tt-ok/3.12.13.19)';
const WEB_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const generateClientId = () =>
  String(10_000_000 + Math.floor(Math.random() * 90_000_000)) + String(10_000_000 + Math.floor(Math.random() * 90_000_000));
const SEARCH_DEVICE_ID = generateClientId();
const SEARCH_INSTALL_ID = generateClientId();

export interface SodaTrack {
  id: string;
  name: string;
  duration: number;
  artists: { name: string }[];
  album: { name: string };
}

export interface ResultGroupItem {
  meta?: { item_type?: string };
  entity?: { track?: SodaTrack };
}

export interface SearchResult {
  result_groups?: { data?: ResultGroupItem[] }[];
}

export interface LyricInfo {
  content?: string;
  lang?: string;
  type?: string;
  id?: string;
  lang_translations?: Record<string, unknown>;
  translations?: { cn?: string };
}

export interface TrackDetailResult {
  status_code?: number;
  lyric?: LyricInfo;
  track?: SodaTrack;
  seo_track?: { track?: SodaTrack };
}

const buildUrl = (path: string, query: Record<string, string>) =>
  `https://api.qishui.com/luna/${path}?` + new URLSearchParams(query).toString();
const buildH5Url = (path: string, query: Record<string, string>) =>
  `https://beta-luna.douyin.com/luna/h5/${path}?` + new URLSearchParams(query).toString();

/** `Search(keyword)` */
export async function search(ctx: ApiContext, keyword: string): Promise<SearchResult | null> {
  const query = {
    device_platform: 'android',
    os: 'android',
    ssmix: 'a',
    cdid: '46556f98-1720-4248-83da-62b74b60b46a',
    channel: 'xiaomi_8478_64',
    aid: '386088',
    app_name: 'luna',
    version_code: '100198030',
    version_name: '19.8.0',
    manifest_version_code: '100198030',
    update_version_code: '100198030',
    resolution: '1080*1920',
    dpi: '480',
    device_type: 'ABR-AL80',
    device_brand: 'HUAWEI',
    language: 'zh',
    os_api: '35',
    os_version: '15',
    ac: 'wifi',
    device_model: 'ABR-AL80',
    tz_name: 'Asia/Shanghai',
    tz_offset: '28800',
    package: 'com.luna.music',
    sim_region: 'cn',
    iid: SEARCH_INSTALL_ID,
    device_id: SEARCH_DEVICE_ID,
    _rticket: String(Date.now()),
    q: keyword,
    cursor: '0',
    count: '20',
  };
  const res = await ctx.http.text(buildUrl('search/track', query), { headers: { Accept: '*/*', 'User-Agent': SEARCH_USER_AGENT } });
  if (!res.trim()) return null;
  return parseJson(res);
}

/** `GetDetail(id)` */
export async function getDetail(ctx: ApiContext, id: string): Promise<TrackDetailResult | null> {
  try {
    const resp = await ctx.http.text(buildH5Url('seo_track', { track_id: id, device_platform: 'web' }), {
      headers: { Accept: 'application/json', 'User-Agent': WEB_USER_AGENT },
    });
    const result = parseJson<TrackDetailResult>(resp);
    if (result?.seo_track) result.track ??= result.seo_track.track;
    return result;
  } catch {
    return null;
  }
}
