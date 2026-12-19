// TypeScript port of Lyricify Lyrics Helper Parsers/QrcParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: .NET `.` (anything but \n, so it also takes \r) is `[^\n]`. A line
// with no timed syllables is kept with empty `syllables` and no times (the C#
// object would throw when its times are read).
import { syllableLine, type LineInfo, type LyricsData, type SyllableInfo } from '../models/index.ts';
import { addOffset } from '../helpers/offset.ts';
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

export function parseLyrics(lines: string[], offset?: number | null): LineInfo[] {
  const list: LineInfo[] = [];
  for (const line of lines) {
    // 处理歌词行
    const item = parseLyricsLine(line);
    if (item != null) list.push(item);
  }
  if (offset != null && offset !== 0) addOffset(list, offset);
  return list;
}

const SYLLABLE = /([^\n]*?)\((\d+),(\d+)\)/g;

export function parseLyricsLine(line: string): LineInfo | null {
  if (line.indexOf(']') !== -1) line = line.slice(line.indexOf(']') + 1);
  const lyricItems: SyllableInfo[] = [];
  for (const match of line.matchAll(SYLLABLE)) {
    const text = match[1];
    const startTime = parseInt(match[2], 10);
    const duration = parseInt(match[3], 10);
    lyricItems.push({ text, startTime, endTime: startTime + duration });
  }
  return syllableLine(lyricItems);
}
