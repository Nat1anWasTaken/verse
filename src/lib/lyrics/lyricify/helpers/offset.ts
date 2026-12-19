// TypeScript port of Lyricify Lyrics Helper Helpers/OffsetHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: a line with a `syllables` array is a SyllableLineInfo, otherwise a
// LineInfo. Merged syllable groups (FullSyllableInfo, see
// optimization/syllable-word-merger.ts) carry `subItems`.
import { refreshLine, type LineInfo, type SyllableInfo } from '../models/index.ts';
import { refreshGroup, type FullSyllableInfo } from './optimization/syllable-word-merger.ts';

/** Subtracts `offset` ms from every time, as the C# does. */
export function addOffset(lines: LineInfo[] | LineInfo, offset: number): void {
  if (Array.isArray(lines)) {
    for (const line of lines) addOffset(line, offset);
    return;
  }
  const line = lines;
  if (line.syllables === undefined) {
    if (line.startTime != null) line.startTime -= offset;
    if (line.endTime != null) line.endTime -= offset;
    return;
  }
  for (const syllable of line.syllables as (SyllableInfo | FullSyllableInfo)[]) {
    if ('subItems' in syllable && syllable.subItems) {
      for (const sub of syllable.subItems) {
        sub.startTime -= offset;
        sub.endTime -= offset;
      }
      refreshGroup(syllable);
    } else {
      syllable.startTime -= offset;
      syllable.endTime -= offset;
    }
  }
  refreshLine(line);
}
