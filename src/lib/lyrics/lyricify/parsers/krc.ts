// TypeScript port of Lyricify Lyrics Helper Parsers/KrcParser.cs (with
// KrcTranslationParser) and the KugouTranslation model from Decrypter/Krc/Model.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: a FullSyllableLineInfo is a syllable line with `translations`
// (possibly empty). Malformed lines throw, as `int.Parse`/ranges do in the C#.
import { syllableLine, type LineInfo, type LyricsData, type SyllableInfo } from '../models/index.ts';
import { addOffset } from '../helpers/offset.ts';
import { fromBase64Utf8 } from '../../codecs/bytes.ts';
import { parseGeneralAttributesToLyricsData } from './attributes.ts';

export interface KugouTranslation {
  content?: { language: number; type: number; lyricContent?: (string[] | null)[] | null }[] | null;
  version?: number;
}

export function parse(krc: string): LyricsData {
  const data: LyricsData = {
    file: { type: 'Krc', syncTypes: 'SyllableSynced', additionalInfo: { attributes: [] } },
    trackMetadata: {},
  };
  const lyricsLines = getSplitedKrc(krc);
  // 处理 Attributes
  const offset = parseGeneralAttributesToLyricsData(data, lyricsLines);
  // 处理歌词
  const lyrics = parseLyricsLines(lyricsLines, offset);
  addTranslations(krc, lyrics);
  data.lines = lyrics;
  return data;
}

/** `ParseLyrics(string krc)`: lyric lines only, no attributes or offset. */
export function parseLyrics(krc: string): LineInfo[] {
  const lyrics = parseLyricsLines(getSplitedKrcWithoutInfoLine(krc));
  addTranslations(krc, lyrics);
  return lyrics;
}

function addTranslations(krc: string, lyrics: LineInfo[]) {
  if (!checkKrcTranslation(krc)) return;
  const lyricsTrans = getTranslationFromKrc(krc);
  if (lyricsTrans == null) return;
  for (let i = 0; i < lyrics.length && i < lyricsTrans.length; i++) {
    let t = lyricsTrans[i];
    t = t !== '//' ? t : '';
    lyrics[i] = { ...lyrics[i], translations: t ? { zh: t } : {} };
  }
}

/** `ParseLyrics(List<string>, int?)` */
export function parseLyricsLines(lyricsLines: string[], offset?: number | null): LineInfo[] {
  const lyrics: LineInfo[] = [];
  for (const line of lyricsLines) {
    if (line.startsWith('[')) {
      const l = parseLyricsLine(line);
      if (l != null) lyrics.push(l);
    }
  }
  if (offset != null && offset !== 0) addOffset(lyrics, offset);
  return lyrics;
}

function splitLines(krc: string): string[] {
  return krc.replaceAll('\r\n', '\n').replaceAll('\r', '').split('\n');
}

/** Keeps lines starting with '[' (the StringBuilder.AppendLine round trip leaves a trailing empty line). */
function getSplitedKrc(krc: string): string[] {
  let sb = '';
  for (const line of splitLines(krc)) if (line.startsWith('[')) sb += line + '\n'; // 确保错误的行头被去除
  return sb.split('\n');
}

function getSplitedKrcWithoutInfoLine(krc: string): string[] {
  let sb = '';
  for (const line of splitLines(krc)) if (line.startsWith('[') && line.length >= 5 && /^\p{Nd}$/u.test(line[1])) sb += line + '\n';
  return sb.split('\n');
}

function intParse(s: string): number {
  const t = s.trim();
  if (!/^[+-]?\d+$/.test(t)) throw new Error(`KRC: not an integer: ${s}`);
  return parseInt(t, 10);
}

export function parseLyricsLine(line: string): LineInfo | null {
  const close = line.indexOf(']');
  if (close === -1) throw new RangeError('KRC line without ]');
  const words = line.slice(close + 1).split(',0>');
  if (words.length < 1) return null;
  const lineTime = line.slice(1, close).split(',');
  const lineStart = intParse(lineTime[0]);
  const syllables: SyllableInfo[] = [];
  if (words[0].length < 1) throw new RangeError('KRC line without word timing');
  let time = words[0].slice(1).split(',');
  let start = intParse(time[0]);
  let duration = intParse(time[1]);
  for (let i = 1; i < words.length; i++) {
    let word = words[i];
    if (word.includes('<')) word = word.slice(0, word.lastIndexOf('<'));
    syllables.push({ startTime: lineStart + start, endTime: lineStart + start + duration, text: word });
    if (words[i].includes('<')) {
      time = words[i].slice(words[i].lastIndexOf('<') + 1).split(',');
      start = intParse(time[0]);
      duration = intParse(time[1]);
    }
  }
  return syllableLine(syllables);
}

function languageBlock(krc: string): string {
  let language = krc.slice(krc.indexOf('[language:') + '[language:'.length);
  const end = language.indexOf(']');
  if (end === -1) throw new RangeError('unterminated [language:]');
  return language.slice(0, end);
}

export function checkKrcTranslation(krc: string): boolean {
  if (!krc.includes('[language:')) return false;
  try {
    const translation = JSON.parse(fromBase64Utf8(languageBlock(krc))) as KugouTranslation;
    if (translation!.content!.length > 0) return true;
  } catch {
    // not a translation
  }
  return false;
}

export function getTranslationFromKrc(krc: string): string[] | null {
  if (!krc.includes('[language:')) return null;
  const translation = JSON.parse(fromBase64Utf8(languageBlock(krc))) as KugouTranslation | null;
  if (translation == null || translation.content == null || translation.content.length === 0) return null;
  try {
    const result: string[] = [];
    const content = translation.content.find((t) => t.type === 1);
    if (content == null) return null;
    for (let i = 0; i < content.lyricContent!.length; i++) {
      const row = content.lyricContent![i]!;
      if (row.length < 1) throw new RangeError('empty translation row');
      result.push(row[0]);
    }
    return result;
  } catch {
    return null;
  }
}

export function getTranslationRawFromKrc(krc: string): KugouTranslation | null {
  if (!krc.includes('[language:')) return null;
  return JSON.parse(fromBase64Utf8(languageBlock(krc))) as KugouTranslation;
}
