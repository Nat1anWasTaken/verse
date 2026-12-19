// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/Musixmatch.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: "every syllable is a plain SyllableInfo" means none has `subItems`.
import { type LineInfo } from '../../models/index.ts';
import { isFullSyllable, merge } from './syllable-word-merger.ts';

const allWhiteSpace = (s: string) => s.split('').every((c) => /\s/.test(c) && c !== '\uFEFF');

export function standardizeMusixmatchLyrics(lines: LineInfo[] | LineInfo): void {
  if (Array.isArray(lines)) {
    for (const line of lines) if (line.syllables !== undefined) standardizeMusixmatchLyrics(line);
    return;
  }
  const syllables = lines.syllables!;
  if (syllables.length === 0 || syllables.some(isFullSyllable)) return;
  // Musixmatch exposes whitespace as its own timed fragment. Attach it to
  // the previous fragment so the shared merger can use it as a word boundary.
  for (let index = 1; index < syllables.length; index++) {
    if (allWhiteSpace(syllables[index].text)) {
      syllables[index - 1].text += syllables[index].text;
      syllables.splice(index--, 1);
    }
  }
  merge(lines);
}
