// TypeScript port of Lyricify Lyrics Helper's Models/ (Apache-2.0,
// https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
//
// Changes from the C# original: classes with lazily computed properties are
// plain objects; a syllable line stores `syllables` and exposes text/start/end
// through the helpers below instead of getters. Enums are string unions
// (TypeScript `enum` is not erasable syntax). Pronunciation data is omitted.

export type LyricsAlignment = 'Unspecified' | 'Left' | 'Right';

export type SyncTypes = 'Unknown' | 'SyllableSynced' | 'LineSynced' | 'MixedSynced' | 'Unsynced';

export type LyricsTypes =
  | 'Unknown'
  | 'LyricifySyllable'
  | 'LyricifyLines'
  | 'Lrc'
  | 'Qrc'
  | 'Krc'
  | 'Yrc'
  | 'Ttml'
  | 'Spotify'
  | 'Musixmatch';

/** Times are milliseconds. */
export interface SyllableInfo {
  text: string;
  startTime: number;
  endTime: number;
}

/**
 * `LineInfo`, `SyllableLineInfo`, `FullLineInfo` and `FullSyllableLineInfo`
 * in one shape. A syllable line has `syllables`; its `text`, `startTime`
 * and `endTime` must then equal `syllableLine()`'s values.
 */
export interface LineInfo {
  text: string;
  startTime?: number;
  endTime?: number;
  lyricsAlignment: LyricsAlignment;
  subLine?: LineInfo;
  syllables?: SyllableInfo[];
  /** Language code → translated text ("zh" for the Chinese translation). */
  translations?: Record<string, string>;
  pronunciation?: string;
}

export interface GeneralAdditionalInfo {
  attributes?: [string, string][];
  /** KRC */
  hash?: string;
  /** Spotify */
  provider?: string;
  providerLyricsId?: string;
  providerDisplayName?: string;
  lyricsLanguage?: string;
}

export interface FileInfo {
  type: LyricsTypes;
  syncTypes: SyncTypes;
  additionalInfo?: GeneralAdditionalInfo;
}

export interface TrackMetadata {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  durationMs?: number;
  isrc?: string;
  language?: string[];
}

export interface LyricsData {
  file?: FileInfo;
  lines?: LineInfo[];
  writers?: string[];
  trackMetadata?: TrackMetadata;
}

/** `TrackMultiArtistMetadata` */
export interface TrackMultiArtistMetadata {
  title?: string;
  artists: string[];
  album?: string;
  albumArtists: string[];
  durationMs?: number;
  isrc?: string;
  language?: string[];
}

/** `LineInfo(text, startTime, endTime)` */
export function lineInfo(text: string, startTime?: number, endTime?: number): LineInfo {
  const l: LineInfo = { text, lyricsAlignment: 'Unspecified' };
  if (startTime !== undefined) l.startTime = startTime;
  if (endTime !== undefined && endTime !== null) l.endTime = endTime;
  return l;
}

/** `SyllableLineInfo(syllables)`: text is the concatenation, times are the first start and last end. */
export function syllableLine(syllables: SyllableInfo[], extra: Partial<LineInfo> = {}): LineInfo {
  return {
    lyricsAlignment: 'Unspecified',
    ...extra,
    syllables,
    text: syllables.map((s) => s.text).join(''),
    startTime: syllables[0]?.startTime,
    endTime: syllables[syllables.length - 1]?.endTime,
  };
}

/** Recompute a syllable line's text and times after its syllables changed (`RefreshProperties`). */
export function refreshLine(line: LineInfo): LineInfo {
  if (line.syllables) Object.assign(line, syllableLine(line.syllables, line));
  return line;
}

export const isSyllableLine = (line: LineInfo): boolean => !!line.syllables?.length;

/** `ILineInfo.Duration` etc. */
export const startTimeWithSubLine = (l: LineInfo) => minNullable(l.startTime, l.subLine?.startTime);
export const endTimeWithSubLine = (l: LineInfo) => maxNullable(l.endTime, l.subLine?.endTime);

/** `ILineInfo.CompareTo`: by start time, lines without one compare equal. */
export function compareLines(a: LineInfo, b: LineInfo): number {
  if (a.startTime == null || b.startTime == null || a.startTime === b.startTime) return 0;
  return a.startTime < b.startTime ? -1 : 1;
}

function minNullable(a?: number, b?: number) {
  if (a == null) return b;
  if (b == null) return a;
  return Math.min(a, b);
}
function maxNullable(a?: number, b?: number) {
  if (a == null) return b;
  if (b == null) return a;
  return Math.max(a, b);
}

/** `CompareHelper.MatchType` */
export const MatchType = {
  Perfect: 100,
  VeryHigh: 99,
  High: 95,
  PrettyHigh: 90,
  Medium: 70,
  Low: 30,
  VeryLow: 10,
  NoMatch: -1,
} as const;
export type MatchType = (typeof MatchType)[keyof typeof MatchType];

/** `Searchers.Searchers` */
export type SearcherName = 'QQMusic' | 'Netease' | 'Kugou' | 'SodaMusic' | 'AppleMusic' | 'Musixmatch' | 'Spotify' | 'LRCLIB';

/**
 * `ISearchResult`: one hit from a searcher, with what's needed to fetch its
 * lyrics in `data` (QQ's numeric ID, KuGou's hash, …).
 */
export interface SearchResult {
  searcher: SearcherName;
  id: string;
  title: string;
  artists: string[];
  album?: string;
  albumArtists?: string[];
  durationMs?: number;
  isrc?: string;
  matchType?: MatchType;
  data?: unknown;
}
