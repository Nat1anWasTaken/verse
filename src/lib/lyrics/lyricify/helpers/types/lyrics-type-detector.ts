// TypeScript port of Lyricify Lyrics Helper Helpers/Types/LyricsTypeDetector.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: Newtonsoft's JObject.Parse becomes JSON.parse (stricter: no comments
// or single quotes). XDocument.Parse becomes the small parser in
// decrypter/xml-utils.ts, which checks tag balance but not every XML rule.
// .NET `\d` (any Unicode decimal digit) is `\p{Nd}`. JS multiline `^` also
// matches after a lone `\r`, .NET's only after `\n`.
import { loadXml, type XmlNode } from '../../decrypter/xml-utils.ts';
import type { LyricsRawTypes } from '../type.ts';

const TTML_NAMESPACE = 'http://www.w3.org/ns/ttml';
const D = String.raw`\p{Nd}`;

// 格式：一个或多个 [分:秒.毫秒] 时间戳，毫秒部分可省略，也支持使用冒号分隔毫秒。
const LRC_LINE = new RegExp(String.raw`^[ \t]*(?:\[${D}+:${D}{1,2}(?:[.:]${D}{1,3})?\])+[^\r\n]*`, 'mu');
// 格式：[开始时间,结束时间]歌词文本；这是 Lyricify Lines 与逐字格式共有的行头。
const BRACKETED_LINE = new RegExp(String.raw`^[ \t]*\[${D}+,${D}+\][^\r\n]*`, 'mu');
// 格式：[行开始时间,行时长]文本(字开始时间,字时长)。
const QRC_LINE = new RegExp(String.raw`^[ \t]*\[${D}+,${D}+\][^\r\n]*\(-?${D}+,${D}+\)[^\r\n]*`, 'mu');
// 格式：[行开始时间,行时长]<相对开始时间,字时长,保留值>文本。
const KRC_LINE = new RegExp(String.raw`^[ \t]*\[${D}+,${D}+\]<-?${D}+,${D}+,${D}+>[^\r\n]*`, 'mu');
// 格式：[行开始时间,行时长](字开始时间,字时长,保留值)文本。
const YRC_LINE = new RegExp(String.raw`^[ \t]*\[${D}+,${D}+\]\(-?${D}+,${D}+,${D}+\)[^\r\n]*`, 'mu');
// 格式：[行属性]文本(字开始时间,字时长)，行属性表示主/背景人声及对齐方式。
const LYRICIFY_SYLLABLE_LINE = new RegExp(String.raw`^[ \t]*\[${D}+\][^\r\n]*\(-?${D}+,${D}+\)[^\r\n]*`, 'mu');
// 匹配任意受支持的逐字时间片段，用于避免把逐字歌词误判为 Lyricify Lines。
const ANY_SYLLABLE_TIMING = new RegExp(String.raw`(?:\(-?${D}+,${D}+(?:,${D}+)?\)|<-?${D}+,${D}+,${D}+>)`, 'u');
// 匹配无法作为标准 XML 解析时的 QRC Full 特征节点与歌词属性。
const QRC_FULL_FALLBACK = /<Lyric_1\b[^>]*\bLyricContent\s*=/i;

const isNullOrWhiteSpace = (s: string | null | undefined) => s == null || s.trim() === '';

export function detect(input: string): LyricsRawTypes {
  if (isNullOrWhiteSpace(input)) return 'Unknown';
  let structuredType = getJsonType(input);
  if (structuredType !== 'Unknown') return structuredType;
  structuredType = getXmlType(input);
  if (structuredType !== 'Unknown') return structuredType;
  if (hasLyricifyLinesTypeMarker(input)) return 'LyricifyLines';
  if (isKrc(input)) return 'Krc';
  if (isYrc(input)) return 'Yrc';
  if (isLyricifySyllable(input)) return 'LyricifySyllable';
  if (isQrc(input)) return 'Qrc';
  if (isLyricifyLines(input)) return 'LyricifyLines';
  if (isLrc(input)) return 'Lrc';
  return 'Unknown';
}

export const isLrc = (input: string) => input != null && LRC_LINE.test(input);
export function isLyricifyLines(input: string): boolean {
  if (input == null) return false;
  if (hasLyricifyLinesTypeMarker(input)) return true;
  return BRACKETED_LINE.test(input) && !ANY_SYLLABLE_TIMING.test(input);
}
export const isLyricifySyllable = (input: string) => input != null && LYRICIFY_SYLLABLE_LINE.test(input);
export const isQrc = (input: string) => input != null && QRC_LINE.test(input);
export const isQrcFull = (input: string) => input != null && getXmlType(input) === 'QrcFull';
export const isKrc = (input: string) => input != null && KRC_LINE.test(input);
export const isYrc = (input: string) => input != null && YRC_LINE.test(input);
export const isYrcFull = (input: string) => input != null && getJsonType(input) === 'YrcFull';
export const isTtml = (input: string) => input != null && getXmlType(input) === 'Ttml';
export const isAppleJson = (input: string) => input != null && getJsonType(input) === 'AppleJson';
export const isSpotify = (input: string) => input != null && getJsonType(input) === 'Spotify';
export const isMusixmatch = (input: string) => input != null && getJsonType(input) === 'Musixmatch';

const hasLyricifyLinesTypeMarker = (input: string) => input.toLowerCase().includes('[type:lyricifylines]');

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `JObject.GetValue(name, OrdinalIgnoreCase)`: an exact match wins, then the first case-insensitive one. */
function get(value: Json, propertyName: string): unknown {
  if (Object.hasOwn(value, propertyName)) return value[propertyName];
  const lower = propertyName.toLowerCase();
  for (const k of Object.keys(value)) if (k.toLowerCase() === lower) return value[k];
  return undefined;
}

function getJsonType(input: string): LyricsRawTypes {
  if (isNullOrWhiteSpace(input) || input.trimStart()[0] !== '{') return 'Unknown';
  let root: unknown;
  try {
    root = JSON.parse(input);
  } catch {
    return 'Unknown';
  }
  if (!isObject(root)) return 'Unknown';
  if (isAppleJsonRoot(root)) return 'AppleJson';
  if (isSpotifyRoot(root)) return 'Spotify';
  if (isMusixmatchRoot(root)) return 'Musixmatch';
  if (isYrcFullRoot(root)) return 'YrcFull';
  return 'Unknown';
}

const localName = (name: string) => name.slice(name.indexOf(':') + 1);

function descendantsAndSelf(node: XmlNode): XmlNode[] {
  const out = [node];
  for (const c of node.children) if (typeof c !== 'string') out.push(...descendantsAndSelf(c));
  return out;
}

function getXmlType(input: string): LyricsRawTypes {
  if (isNullOrWhiteSpace(input) || input.trimStart()[0] !== '<') return 'Unknown';
  try {
    const document = loadXml(input);
    const root = document.children.find((c): c is XmlNode => typeof c !== 'string');
    if (!root) return 'Unknown';
    if (
      descendantsAndSelf(root).some(
        (e) =>
          localName(e.name).toLowerCase() === 'lyric_1' &&
          [...e.attributes.keys()].some((a) => localName(a).toLowerCase() === 'lyriccontent'),
      )
    )
      return 'QrcFull';
    const prefix = root.name.includes(':') ? root.name.slice(0, root.name.indexOf(':')) : '';
    const ns = root.attributes.get(prefix ? `xmlns:${prefix}` : 'xmlns') ?? '';
    if (localName(root.name).toLowerCase() === 'tt' && ns === TTML_NAMESPACE) return 'Ttml';
  } catch {
    if (QRC_FULL_FALLBACK.test(input)) return 'QrcFull';
  }
  return 'Unknown';
}

function isAppleJsonRoot(root: Json): boolean {
  const data = get(root, 'data');
  if (!Array.isArray(data)) return false;
  for (const item of data.filter(isObject)) {
    if (isSyllableLyricsItem(item)) return true;
    const relationships = get(item, 'relationships');
    if (!isObject(relationships)) continue;
    const syllableLyrics = get(relationships, 'syllable-lyrics');
    if (!isObject(syllableLyrics)) continue;
    const relationshipData = get(syllableLyrics, 'data');
    if (!Array.isArray(relationshipData)) continue;
    if (relationshipData.filter(isObject).some(isSyllableLyricsItem)) return true;
  }
  return false;
}

function isSyllableLyricsItem(item: Json): boolean {
  const type = get(item, 'type');
  const typeStr = type == null ? null : String(type);
  if (typeStr && typeStr.toLowerCase() !== 'syllable-lyrics') return false;
  const attributes = get(item, 'attributes');
  if (!isObject(attributes)) return false;
  return hasNonEmptyString(attributes, 'ttml') || hasNonEmptyString(attributes, 'ttmlLocalizations');
}

function isSpotifyRoot(root: Json): boolean {
  const lyrics = get(root, 'lyrics');
  return isObject(lyrics) && typeof get(lyrics, 'syncType') === 'string' && Array.isArray(get(lyrics, 'lines'));
}

function isMusixmatchRoot(root: Json): boolean {
  const message = get(root, 'message');
  if (!isObject(message)) return false;
  const body = get(message, 'body');
  if (!isObject(body)) return false;
  const calls = get(body, 'macro_calls');
  if (!isObject(calls)) return false;
  return get(calls, 'track.richsync.get') != null || get(calls, 'track.subtitles.get') != null || get(calls, 'track.lyrics.get') != null;
}

function isYrcFullRoot(root: Json): boolean {
  const yrc = get(root, 'yrc');
  return isObject(yrc) && typeof get(yrc, 'lyric') === 'string';
}

function hasNonEmptyString(value: Json, propertyName: string): boolean {
  const v = get(value, propertyName);
  // JToken.Value<string>() converts scalars to their text; objects/arrays throw (treated as not a string here).
  if (v == null || typeof v === 'object') return false;
  return !isNullOrWhiteSpace(String(v));
}
