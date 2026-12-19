// TypeScript port of Lyricify Lyrics Helper Parsers/Models/Yrc.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: JSON property names are used directly.

/** A NetEase credit line: `{"t":0,"c":[{"tx":"作词: "},{"tx":"…","li":"…","or":"…"}]}` */
export interface CreditsInfo {
  t: number;
  c: { tx: string; li?: string; or?: string }[];
}
