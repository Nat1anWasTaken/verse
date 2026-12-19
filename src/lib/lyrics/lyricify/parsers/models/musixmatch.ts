// TypeScript port of Lyricify Lyrics Helper Parsers/Models/Musixmatch.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: JSON property names are used directly.

/** One RichSync line: `ts`/`te` in seconds (C# float), words `l` with offsets `o` (s) from `ts`. */
export interface RichSyncedLine {
  ts: number;
  te: number;
  l: { c: string; o: number }[];
  x: string;
}
