// TypeScript port of Lyricify Lyrics Helper Parsers/SpotifyParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: JSON.parse instead of Newtonsoft; `SpotifyAdditionalInfo` fields go
// into `file.additionalInfo`. A syllable slice past the end of `words` throws,
// like the C# range.
import { lineInfo, syllableLine, type LineInfo, type LyricsData, type SyllableInfo, type SyncTypes } from '../models/index.ts';
import { countOf, msOf, type SpotifyColorLyrics, type SpotifyLyrics, type SpotifyLyricsLine } from './models/spotify.ts';

export function parse(rawJson: string): LyricsData | null {
  const colorLyrics = JSON.parse(rawJson) as SpotifyColorLyrics | null;
  if (colorLyrics != null && colorLyrics.lyrics != null) {
    const lyrics = parseLyrics(colorLyrics.lyrics);
    const syncTypes: SyncTypes =
      colorLyrics.lyrics.syncType === 'UNSYNCED'
        ? 'Unsynced'
        : colorLyrics.lyrics.syncType === 'LINE_SYNCED'
          ? 'LineSynced'
          : colorLyrics.lyrics.syncType === 'SYLLABLE_SYNCED'
            ? 'SyllableSynced'
            : 'Unknown';
    const l = colorLyrics.lyrics;
    const additionalInfo: NonNullable<NonNullable<LyricsData['file']>['additionalInfo']> = {
      provider: l.provider,
      providerLyricsId: l.providerLyricsId,
      providerDisplayName: l.providerDisplayName,
    };
    if (l.language) additionalInfo.lyricsLanguage = l.language;
    return { file: { type: 'Spotify', syncTypes, additionalInfo }, lines: lyrics };
  }
  return null;
}

export function parseLyrics(lyrics: SpotifyLyrics): LineInfo[] {
  if (lyrics.syncType === 'UNSYNCED') return parseUnsyncedLyrics(lyrics.lines);
  return parseSyncedLyrics(lyrics.lines);
}

export function parseUnsyncedLyrics(lyrics: SpotifyLyricsLine[]): LineInfo[] {
  return lyrics.map((line) => lineInfo(line.words));
}

export function parseSyncedLyrics(lyrics: SpotifyLyricsLine[]): LineInfo[] {
  const list: LineInfo[] = [];
  for (const line of lyrics) {
    if (line.syllables != null && line.syllables.length > 0) {
      const syllables: SyllableInfo[] = [];
      let i = 0;
      for (const syllable of line.syllables) {
        const n = countOf(syllable.numChars);
        if (i + n > line.words.length || n < 0) throw new RangeError('Spotify syllable beyond the line text');
        syllables.push({ text: line.words.slice(i, i + n), startTime: msOf(syllable.startTimeMs), endTime: msOf(syllable.endTimeMs) });
        i += n;
      }
      list.push(syllableLine(syllables));
    } else {
      const end = msOf(line.endTimeMs);
      list.push(end !== 0 ? lineInfo(line.words, msOf(line.startTimeMs), end) : lineInfo(line.words, msOf(line.startTimeMs)));
    }
  }
  return list;
}
