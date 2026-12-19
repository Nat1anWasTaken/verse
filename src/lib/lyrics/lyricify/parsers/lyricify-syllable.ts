// TypeScript port of Lyricify Lyrics Helper Parsers/LyricifySyllableParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: SyllableLineInfoWithSubLineState is a line plus `isBackgroundVocals`.
// .NET `.` is `[^\n]`. One deliberate fix: the C# checks `i >= list.Count`
// before reading `list[i + 1]`, which throws when the last line is a
// bracketed background line; this port checks `i + 1 >= list.length`.
// `file.type` is 'Qrc', as in the C# (sic).
import { syllableLine, type LineInfo, type LyricsAlignment, type LyricsData, type SyllableInfo } from '../models/index.ts';
import { addOffset } from '../helpers/offset.ts';
import { isNumber } from '../helpers/general/string.ts';
import { parseGeneralAttributesToLyricsData } from './attributes.ts';

export function parse(lyrics: string): LyricsData {
  const lyricsLines = lyrics.trim().split('\n');
  const data: LyricsData = {
    trackMetadata: {},
    file: { type: 'Qrc', syncTypes: 'SyllableSynced', additionalInfo: { attributes: [] } },
  };
  // 处理 Attributes
  const offset = parseGeneralAttributesToLyricsData(data, lyricsLines);
  // 处理歌词行
  data.lines = parseLyrics(lyricsLines, offset);
  return data;
}

interface StatefulLine {
  line: LineInfo;
  isBackgroundVocals: boolean | null;
}

const isBracketedLyrics = (l: StatefulLine) =>
  (l.line.text.startsWith('(') || l.line.text.startsWith('（')) && (l.line.text.endsWith(')') || l.line.text.endsWith('）'));

/** `GetSyllableLineInfo`: a plain syllable line with the same syllables, alignment and sub line. */
const plainLine = (l: StatefulLine): LineInfo =>
  syllableLine(l.line.syllables ?? [], { lyricsAlignment: l.line.lyricsAlignment, subLine: l.line.subLine });

export function parseLyrics(lines: string[], offset?: number | null): LineInfo[] {
  const list: StatefulLine[] = [];
  for (const line of lines) {
    // 处理歌词行
    const item = parseLyricsLine(line);
    if (item != null) list.push(item);
  }
  // 将背景人声歌词放入主歌词
  const newList = setBackgroundVocalsInfo(list);
  // 应用 Offset
  if (offset != null && offset !== 0) addOffset(newList, offset);
  return newList;
}

export function setBackgroundVocalsInfo(list: StatefulLine[]): LineInfo[] {
  // 将已有背景人声行属性的歌词放入主歌词
  for (let i = 1; i < list.length; i++) {
    if (list[i].isBackgroundVocals === true) {
      list[i - 1].line.subLine = plainLine(list[i]);
      list.splice(i--, 1);
    }
  }
  // 判断没有预设属性的行
  const isNotBackgroundVocals = (l: StatefulLine) =>
    (l.isBackgroundVocals === null && !isBracketedLyrics(l)) || l.isBackgroundVocals === false;
  for (let i = 1; i < list.length; i++) {
    if (list[i].isBackgroundVocals === null && isBracketedLyrics(list[i])) {
      // 是符合背景人声条件的歌词行
      if (isNotBackgroundVocals(list[i - 1]) && list[i - 1].line.subLine == null) {
        // 上一行符合主歌词行的条件
        if (i + 1 >= list.length || isNotBackgroundVocals(list[i + 1])) {
          // 下一行不是背景歌词行
          list[i - 1].line.subLine = plainLine(list[i]);
          list.splice(i--, 1);
        }
      }
    }
  }
  // 移除 IsBackgroundVocals 属性
  return list.map(plainLine);
}

const SYLLABLE = /([^\n]*?)\((\d+),(\d+)\)/g;

export function parseLyricsLine(line: string): StatefulLine | null {
  const lyricItems: SyllableInfo[] = [];
  let isBackgroundVocals: boolean | null = null;
  let lyricsAlignment: LyricsAlignment = 'Unspecified';
  if (line.indexOf(']') !== -1) {
    const properties = line.slice(0, line.indexOf(']'));
    if (properties.length > 1 && isNumber(properties.slice(1))) {
      const p = parseInt(properties.slice(1), 10);
      // 读取预设的背景人声
      if (p >= 6) isBackgroundVocals = true;
      else if (p >= 3) isBackgroundVocals = false;
      // 读取预设的对唱视图
      switch (p % 3) {
        case 0:
          lyricsAlignment = 'Unspecified';
          break;
        case 1:
          lyricsAlignment = 'Left';
          break;
        case 2:
          lyricsAlignment = 'Right';
          break;
      }
    }
    line = line.slice(line.indexOf(']') + 1);
  }
  for (const match of line.matchAll(SYLLABLE)) {
    const text = match[1];
    const startTime = parseInt(match[2], 10);
    const duration = parseInt(match[3], 10);
    lyricItems.push({ text, startTime, endTime: startTime + duration });
  }
  return { line: syllableLine(lyricItems, { lyricsAlignment }), isBackgroundVocals };
}
