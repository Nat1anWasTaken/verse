// TypeScript port of Lyricify Lyrics Helper Parsers/Models/Spotify.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: JSON shapes only; the C# computed `StartTime`/`EndTime`/`CharsCount`
// getters are the `msOf`/`countOf` helpers (int.Parse, 0 on failure).

export interface SpotifyColorLyrics {
  lyrics: SpotifyLyrics;
  colors?: SpotifyColors;
  hasVocalRemoval?: boolean;
}

export interface SpotifyLyrics {
  syncType: string;
  lines: SpotifyLyricsLine[];
  provider?: string;
  providerLyricsId?: string;
  providerDisplayName?: string;
  syncLyricsUri?: string;
  isDenseTypeface?: boolean;
  alternatives?: AlternativeItem[];
  language?: string;
  isRtlLanguage?: boolean;
  fullscreenAction?: string;
}

export interface SpotifyLyricsLine {
  startTimeMs: string | number;
  endTimeMs?: string | number;
  words: string;
  syllables?: SyllableItem[];
}

export interface SyllableItem {
  startTimeMs: string | number;
  endTimeMs?: string | number;
  numChars: string | number;
}

export interface AlternativeItem {
  language: string;
  lines: string[];
  isRtlLanguage: boolean;
}

export interface SpotifyColors {
  background: number;
  text: number;
  highlightText: number;
}

/** `int.Parse(x)` with the C# getters' fallback to 0. */
export function msOf(value: string | number | null | undefined): number {
  if (value == null) return 0;
  const t = String(value).trim();
  if (!/^[+-]?\d+$/.test(t)) return 0;
  const n = parseInt(t, 10);
  return n > 2147483647 || n < -2147483648 ? 0 : n;
}
export const countOf = msOf;
