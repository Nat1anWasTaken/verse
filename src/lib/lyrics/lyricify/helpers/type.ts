// TypeScript port of Lyricify Lyrics Helper Helpers/TypeHelper.cs and the
// LyricsRawTypes enum from Models/LyricsTypes.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: enums are string unions; `Enum.TryParse(ignoreCase)` is a
// case-insensitive lookup over the union's names.
import type { LyricsTypes } from '../models/index.ts';
import { detect } from './types/lyrics-type-detector.ts';

export type LyricsRawTypes =
  | 'Unknown'
  | 'LyricifySyllable'
  | 'LyricifyLines'
  | 'Lrc'
  | 'Qrc'
  | 'QrcFull'
  | 'Krc'
  | 'Yrc'
  | 'YrcFull'
  | 'Ttml'
  | 'AppleJson'
  | 'Spotify'
  | 'Musixmatch';

const RAW_TYPES: LyricsRawTypes[] = [
  'Unknown',
  'LyricifySyllable',
  'LyricifyLines',
  'Lrc',
  'Qrc',
  'QrcFull',
  'Krc',
  'Yrc',
  'YrcFull',
  'Ttml',
  'AppleJson',
  'Spotify',
  'Musixmatch',
];

export function getLyricsTypes(lyrics: string): LyricsRawTypes {
  return detect(lyrics);
}

export function getLyricsType(type: LyricsRawTypes): LyricsTypes {
  switch (type) {
    case 'LyricifySyllable':
      return 'LyricifySyllable';
    case 'LyricifyLines':
      return 'LyricifyLines';
    case 'Lrc':
      return 'Lrc';
    case 'Qrc':
    case 'QrcFull':
      return 'Qrc';
    case 'Krc':
      return 'Krc';
    case 'Yrc':
    case 'YrcFull':
      return 'Yrc';
    case 'Ttml':
    case 'AppleJson':
      return 'Ttml';
    case 'Spotify':
      return 'Spotify';
    case 'Musixmatch':
      return 'Musixmatch';
    default:
      return 'Unknown';
  }
}

/** Returns the parsed type, or null when the name is not recognised (`TryParseRawType` returning false). */
export function tryParseRawType(name: string | null | undefined): LyricsRawTypes | null {
  if (name == null || name.trim() === '') return null;
  const value = name.trim();
  if (!/^\p{Nd}/u.test(value)) {
    const t = RAW_TYPES.find((x) => x.toLowerCase() === value.toLowerCase());
    if (t && t !== 'Unknown') return t;
  }
  let type: LyricsRawTypes;
  switch (value.toUpperCase()) {
    case 'QRC (FULL)':
    case 'QRC (XML)':
      type = 'QrcFull';
      break;
    case 'YRC (FULL)':
    case 'YRC (JSON)':
      type = 'YrcFull';
      break;
    case 'APPLE MUSIC (JSON)':
    case 'APPLE MUSIC JSON':
    case 'APPLE MUSIC':
      type = 'AppleJson';
      break;
    case 'LYRICIFY LINE':
    case 'LYRICIFY LINES':
      type = 'LyricifyLines';
      break;
    case 'LYRICIFY SYLLABLE':
    case 'LYRICIFY SYLLABLES':
      type = 'LyricifySyllable';
      break;
    case 'MUSIXMATCH (JSON)':
    case 'MUSIXMATCH JSON':
    case 'MUSIXMATCHJSON':
      type = 'Musixmatch';
      break;
    case 'SPOTIFY (JSON)':
    case 'SPOTIFY JSON':
    case 'SPOTIFYJSON':
      type = 'Spotify';
      break;
    default:
      type = 'Unknown';
  }
  return type !== 'Unknown' ? type : null;
}

export function getDisplayName(type: LyricsRawTypes): string {
  switch (type) {
    case 'Lrc':
      return 'LRC';
    case 'Qrc':
      return 'QRC';
    case 'QrcFull':
      return 'QRC (Full)';
    case 'Krc':
      return 'KRC';
    case 'Yrc':
      return 'YRC';
    case 'YrcFull':
      return 'YRC (Full)';
    case 'Ttml':
      return 'TTML';
    case 'AppleJson':
      return 'Apple Music (JSON)';
    case 'LyricifyLines':
      return 'Lyricify Lines';
    case 'LyricifySyllable':
      return 'Lyricify Syllable';
    case 'Musixmatch':
      return 'Musixmatch (JSON)';
    case 'Spotify':
      return 'Spotify (JSON)';
    default:
      return '';
  }
}

export function getRawTypeDisplayName(name: string | null | undefined): string {
  if (name == null || name.trim() === '') return '';
  const type = tryParseRawType(name);
  return type ? getDisplayName(type) : name.trim();
}

export function isLyricsType(lyrics: string, type: LyricsTypes | LyricsTypes[]): boolean {
  if (Array.isArray(type)) {
    if (!type.length) return false;
    const rawType = getLyricsTypes(lyrics);
    if (rawType === 'Unknown') return false;
    const t = getLyricsType(rawType);
    return t !== 'Unknown' && type.includes(t);
  }
  if (type === 'Unknown') return false;
  const rawType = getLyricsTypes(lyrics);
  return rawType !== 'Unknown' && getLyricsType(rawType) === type;
}
