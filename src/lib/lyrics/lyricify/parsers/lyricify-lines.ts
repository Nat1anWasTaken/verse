// TypeScript port of Lyricify Lyrics Helper Parsers/LyricifyLinesParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: none in behaviour.
import { type LineInfo, type LyricsData } from '../models/index.ts';
import { between } from '../helpers/general/string.ts';
import { parseGeneralAttributesToLyricsData, parseIntStrict } from './attributes.ts';

export function parse(lyrics: string): LyricsData {
  const lyricsLines = lyrics.replaceAll('[type:LyricifyLines]', '').trim().split('\n');
  const data: LyricsData = {
    trackMetadata: {},
    file: { syncTypes: 'LineSynced', type: 'LyricifyLines', additionalInfo: { attributes: [] } },
  };
  // 处理 Attributes
  const offset = parseGeneralAttributesToLyricsData(data, lyricsLines);
  data.lines = parseLyrics(lyricsLines, offset);
  return data;
}

export function parseLyrics(lines: string[], offset?: number | null): LineInfo[] {
  const off = offset ?? 0;
  const lyricsArray: LineInfo[] = [];
  for (const line of lines) {
    if (!line.startsWith('[') || !line.includes(',') || !line.includes(']')) continue;
    const begin = parseIntStrict(between(line, '[', ','));
    const end = parseIntStrict(between(line, ',', ']'));
    if (begin === null || end === null) continue; // int.Parse threw; the C# swallows it
    const text = line.slice(line.indexOf(']') + 1).trim();
    lyricsArray.push({ text, startTime: begin - off, endTime: end - off, lyricsAlignment: 'Unspecified' });
  }
  return lyricsArray;
}
