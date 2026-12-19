// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/InfoLines.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: `trackInfo` is a TrackMetadata or a TrackMultiArtistMetadata (told
// apart by its `artists` array; its `Artist` is the artists joined by ", ").
// OrdinalIgnoreCase comparisons upper-case each UTF-16 unit, as .NET does.
import type { LineInfo, LyricsData, TrackMetadata, TrackMultiArtistMetadata } from '../../models/index.ts';
import { toSC } from '../general/chinese.ts';
import { hasChinese } from '../general/string.ts';

export type TrackInfo = TrackMetadata | TrackMultiArtistMetadata;

const isMulti = (t: TrackInfo | null | undefined): t is TrackMultiArtistMetadata =>
  !!t && Array.isArray((t as TrackMultiArtistMetadata).artists);
const artistOf = (t: TrackInfo): string | undefined => (isMulti(t) ? t.artists.join(', ') : t.artist);
const isNullOrWhiteSpace = (s: string | null | undefined) => s == null || s.trim() === '';

/** Per-UTF-16-unit upper case (length preserving), like OrdinalIgnoreCase. */
function upper(s: string): string {
  let out = '';
  for (const c of s.split('')) {
    const u = c.toUpperCase();
    out += u.length === 1 ? u : c;
  }
  return out;
}
const containsIgnoreCase = (s: string, p: string) => upper(s).includes(upper(p));
const equalsIgnoreCase = (a: string, b: string) => upper(a) === upper(b);

export function checkInfoLinesOfData(lyrics: LyricsData): boolean[] {
  return checkInfoLines(lyrics.lines!, lyrics.trackMetadata);
}
export function getHeadingInfoLinesCountOfData(lyrics: LyricsData): number {
  return getHeadingInfoLinesCount(lyrics.lines!, lyrics.trackMetadata);
}
export function getEndingInfoLinesCountOfData(lyrics: LyricsData): number {
  return getEndingInfoLinesCount(lyrics.lines!, lyrics.trackMetadata);
}

/** One flag per line: true for credit/info lines (heading, ending, and matching lines in between). */
export function checkInfoLines(lines: LineInfo[], trackInfo?: TrackInfo | null): boolean[] {
  if (lines == null) return null!;
  const n = lines.length;
  const flags: boolean[] = Array.from({ length: n }, () => false);
  if (n === 0) return flags;
  const startCount = getHeadingInfoLinesCount(lines, trackInfo);
  const endCount = getEndingInfoLinesCount(lines, trackInfo);
  for (let i = 0; i < startCount && i < n; i++) flags[i] = true;
  for (let i = n - endCount; i < n; i++) if (i >= 0) flags[i] = true;
  // Middle part
  const midStart = Math.min(Math.max(startCount, 0), n);
  const midEndExclusive = Math.min(Math.max(n - endCount, 0), n);
  for (let i = midStart; i < midEndExclusive; i++) {
    if (isInfoLine(getLineText(lines[i]), trackInfo)) flags[i] = true;
  }
  return flags;
}

export function getHeadingInfoLinesCount(lines: LineInfo[], trackInfo?: TrackInfo | null): number {
  if (lines == null || lines.length === 0) return 0;
  // Special-case: "Title + Artist"
  let i = 0;
  if (trackInfo != null && lines.length > 0) {
    const first = getLineText(lines[0]);
    if (looksLikeTitleAndArtistLine(first, trackInfo)) i++;
    else if (i === 0 && lines.length >= 3) {
      if (isInfoLine(getLineText(lines[1]), trackInfo)) i += 2;
    }
  }
  for (; i < lines.length; i++) {
    const text = getLineText(lines[i]);
    if (isNullOrWhiteSpace(text)) {
      if (hasUpcomingInfo(lines, i, trackInfo)) continue;
      break;
    }
    if (isInfoLine(text, trackInfo)) continue;
    if (i + 1 < lines.length && isInfoLine(getLineText(lines[i + 1]), trackInfo)) {
      i++;
      continue;
    }
    break;
  }
  return i;
}

export function getEndingInfoLinesCount(lines: LineInfo[], trackInfo?: TrackInfo | null): number {
  if (lines == null || lines.length === 0) return 0;
  let count = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    const text = getLineText(lines[i]);
    if (isNullOrWhiteSpace(text)) {
      if (hasPreviousInfo(lines, i, trackInfo)) {
        count++;
        continue;
      }
      break;
    }
    if (isInfoLine(text, trackInfo)) {
      count++;
      continue;
    }
    break;
  }
  return count;
}

export function isInfoLine(text: string | null | undefined, trackInfo?: TrackInfo | null): boolean {
  if (isNullOrWhiteSpace(text)) return false;
  const str = toSC(text!.replaceAll('：', ': ')).trim();
  if (looksLikeArtistSpeakerLabel(text!, trackInfo)) return false;
  if (isStringTencentClaiming(str)) return true;
  if (isStringCreditBy(str)) return true;
  const hitDict = containsAnyKeyword(str, TITLE_LINE_INFO_DICT);
  const hasColon = str.includes(':') || str.includes('：');
  if (!hitDict || !hasColon) return isStringCopyrightClaiming(str);
  return true;
}

// prettier-ignore
export const TITLE_LINE_INFO_DICT: string[] = [
  "音", "声", "词", "曲", "鼓", "笛", "编曲", "吉他", "吉它", "贝斯", "缩混", "胡琴", "扬琴", "提琴", "录音", "弦乐", "键盘", "钢琴", "童声",
  "助理", "古筝", "琵琶", "笛子", "二胡", "唢呐", "出品", "和声", "和音", "编写", "混音", "封面", "营销", "发行", "制作", "监制", "策划", "企划",
  "推广", "母带", "编写", "文案", "编辑", "统筹", "总监", "鸣谢", "感谢", "设计", "视觉", "小号", "长号", "管乐", "管弦", "工程", "簧管", "巴松",
  "原唱", "配唱", "伴唱", "轨道", "演唱", "尺八", "乐队", "调校", "伴奏", "主唱", "曲绘", "呼麦", "校对", "设计", "商务", "合作", "合唱", "指挥",
  "经纪", "戏腔", "团队", "协作", "顾问", "翻译", "摄影", "协力", "艺人", "行销", "媒介", "运营", "宣传", "管理", "单位", "支持", "平台", "录混",
  "宣发", "念白", "厂牌", "分轨", "贴混", "古琴", "调教", "题字", "海报", "图绘", "影像", "导演", "造型", "妆发", "执行", "拍摄", "服装", "制片",
  "灯光", "道具", "剪辑", "调色", "合成", "承制", "公司", "单簧管", "萨克斯", "打击乐", "合成器", "马头琴", "热瓦普", "葫芦丝", "冬不拉", "工作室",
  "科布兹", "专辑介绍", "巴拉莱卡", "OA", "OP", "OT", "PV", "SP", "A&R", "PGM", "ISRC", "Bass", "Drum", "Pads", "Brass",
  "Cello", "Choir", "Horns", "Mixed", "Mixer", "Piano", "Synth", "Viola", "Vocal", "Winds", "Kobza",
  "Assist", "Violin", "Mixing", "String", "Guitar", "Master", "Chorus", "Record", "violins", "Arrange",
  "Conduct", "Editing", "Hormony", "Ocarina", "Produce", "Strings", "Whistle", "Stylist", "Engineer",
  "Keyboard", "Director", "Harmonica", "Mastering", "Recording", "Balalaika", "Percussion", "Programing",
  "Production", "Programming", "Additional programming", "Irish whistle",
];

const getLineText = (line: LineInfo | null | undefined) => line?.text ?? '';

function containsAny(s: string, ...parts: string[]): boolean {
  for (const p of parts) {
    if (!p) continue;
    if (containsIgnoreCase(s, p)) return true;
  }
  return false;
}

function containsAnyKeyword(s: string, dict: string[]): boolean {
  if (dict == null || dict.length === 0) return false;
  for (const k of dict) {
    if (isNullOrWhiteSpace(k)) continue;
    if (containsIgnoreCase(s, k)) return true;
  }
  return false;
}

function hasUpcomingInfo(lines: LineInfo[], index: number, trackInfo?: TrackInfo | null): boolean {
  let seen = 0;
  for (let i = index + 1; i < lines.length && seen < 2; i++) {
    const t = getLineText(lines[i]);
    if (isNullOrWhiteSpace(t)) continue;
    seen++;
    if (isInfoLine(t, trackInfo)) return true;
  }
  return false;
}

function hasPreviousInfo(lines: LineInfo[], index: number, trackInfo?: TrackInfo | null): boolean {
  let seen = 0;
  for (let i = index - 1; i >= 0 && seen < 2; i--) {
    const t = getLineText(lines[i]);
    if (isNullOrWhiteSpace(t)) continue;
    seen++;
    if (isInfoLine(t, trackInfo)) return true;
  }
  return false;
}

function looksLikeArtistSpeakerLabel(raw: string, trackInfo?: TrackInfo | null): boolean {
  // If any artist equals "Artist:" then NOT titleline
  const t = raw.trim();
  if (!t.endsWith(':')) return false;
  // Multi-artist
  if (isMulti(trackInfo) && trackInfo.artists.length > 0) {
    for (const artist of trackInfo.artists) {
      if (isNullOrWhiteSpace(artist)) continue;
      if (equalsIgnoreCase(artist.trim() + ':', t)) return true;
    }
  }
  // Single artist
  const single = trackInfo ? artistOf(trackInfo) : undefined;
  if (!isNullOrWhiteSpace(single)) {
    if (equalsIgnoreCase(single!.trim() + ':', t)) return true;
  }
  return false;
}

function looksLikeTitleAndArtistLine(line: string, trackInfo: TrackInfo): boolean {
  if (isNullOrWhiteSpace(line)) return false;
  const lineNorm = (line ?? '').toLowerCase().replaceAll('’', "'");
  const titleNorm = toSC((trackInfo.title ?? '').toLowerCase(), true).replaceAll('’', "'");
  const artistNorm = toSC((artistOf(trackInfo) ?? '').toLowerCase(), true)
    .replaceAll('’', "'")
    .replaceAll(', ', '/');
  const titleHit = containsTitle(lineNorm, titleNorm);
  const artistHit = containsArtists(lineNorm, trackInfo, artistNorm);
  if (titleHit && artistHit) return true;
  if ((trackInfo.title ?? '').includes(' - ')) {
    const parts = (trackInfo.title ?? '').toLowerCase().replaceAll('’', "'").split(/ - /i);
    if (parts.length > 0) {
      const t0 = parts[0];
      if (!isNullOrWhiteSpace(t0) && lineNorm.includes(t0) && lineNorm.includes(artistNorm)) return true;
    }
  }
  if (hasChinese(trackInfo.title ?? '')) {
    if (line.includes(toSC(trackInfo.title ?? '')) && line.includes(toSC(artistOf(trackInfo) ?? ''))) return true;
  }
  return false;
}

function containsTitle(lineLower: string, titleLower: string): boolean {
  if (isNullOrWhiteSpace(titleLower)) return false;
  if (lineLower.includes(titleLower)) return true;
  // line has "(...)" => compare before '('
  const idx = lineLower.indexOf('(');
  if (idx > 0) {
    const before = lineLower.slice(0, idx);
    if (before.includes(titleLower)) return true;
  }
  // title has "(...)" => compare before '('
  const tIdx = titleLower.indexOf('(');
  if (tIdx > 0) {
    const before = titleLower.slice(0, tIdx).trim();
    if (before.length > 0 && lineLower.includes(before)) return true;
  }
  // title has " - " => compare before " - "
  const dash = titleLower.indexOf(' - ');
  if (dash > 0) {
    const before = titleLower.slice(0, dash).trim();
    if (before.length > 0 && lineLower.includes(before)) return true;
  }
  return false;
}

function containsArtists(lineLower: string, trackInfo: TrackInfo, singleArtistNorm: string): boolean {
  if (!isNullOrWhiteSpace(singleArtistNorm) && lineLower.includes(singleArtistNorm)) return true;
  if (isMulti(trackInfo) && trackInfo.artists.length > 0) {
    let hit = 0;
    for (const a of trackInfo.artists) {
      if (isNullOrWhiteSpace(a)) continue;
      const norm = toSC(a.toLowerCase(), true).replaceAll('’', "'").replaceAll(', ', '/');
      if (norm.length > 0 && lineLower.includes(norm)) hit++;
    }
    if (hit > 1 || (hit === 1 && trackInfo.artists.length === 1)) return true;
  }
  return false;
}

function isStringTencentClaiming(str: string): boolean {
  if (str == null) return false;
  const s = toSC(str);
  return (s.includes('腾讯') || s.includes('TME')) && s.includes('享有') && s.includes('翻译') && s.includes('权');
}

function isStringCreditBy(str: string): boolean {
  if (containsAny(str, 'st:', 'or:', 'Lyrics:', ' by:', ' By:')) return true;
  if (containsIgnoreCase(str, 'er:') && !containsIgnoreCase(str, 'Tedder:') && !containsIgnoreCase(str, 'Bieber:')) return true;
  return false;
}

function isStringCopyrightClaiming(str: string): boolean {
  let score = 0;
  for (const w of ['未经', '许可', '授权', '不得', '请勿', '使用', '版权']) if (str.includes(w)) score++;
  return score >= 4;
}
