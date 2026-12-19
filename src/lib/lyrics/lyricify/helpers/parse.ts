// TypeScript port of Lyricify Lyrics Helper Helpers/ParseHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: TTML is not parsed here: Apple Music TTML goes to <am-lyrics>
// (synced-lyrics), which parses it itself, so `Ttml` returns null. QrcFull,
// YrcFull and AppleJson return null, as in the C#.
import type { LyricsData } from '../models/index.ts';
import { getLyricsTypes, type LyricsRawTypes } from './type.ts';
import * as LyricifySyllableParser from '../parsers/lyricify-syllable.ts';
import * as LyricifyLinesParser from '../parsers/lyricify-lines.ts';
import * as LrcParser from '../parsers/lrc.ts';
import * as QrcParser from '../parsers/qrc.ts';
import * as KrcParser from '../parsers/krc.ts';
import * as YrcParser from '../parsers/yrc.ts';
import * as SpotifyParser from '../parsers/spotify.ts';
import * as MusixmatchParser from '../parsers/musixmatch.ts';

/** Detects the format, then parses. Null when the format is unknown or unsupported here. */
export function parseLyrics(lyrics: string, lyricsRawType?: LyricsRawTypes): LyricsData | null {
  if (lyricsRawType === undefined) {
    const type = getLyricsTypes(lyrics);
    if (type !== 'Unknown') return parseLyrics(lyrics, type);
    return null;
  }
  switch (lyricsRawType) {
    case 'LyricifySyllable':
      return LyricifySyllableParser.parse(lyrics);
    case 'LyricifyLines':
      return LyricifyLinesParser.parse(lyrics);
    case 'Lrc':
      return LrcParser.parse(lyrics);
    case 'Qrc':
      return QrcParser.parse(lyrics);
    case 'Krc':
      return KrcParser.parse(lyrics);
    case 'Yrc':
      return YrcParser.parse(lyrics);
    case 'Ttml':
      return null; // TtmlParser is not ported; hand TTML to synced-lyrics as text.
    case 'Spotify':
      return SpotifyParser.parse(lyrics);
    case 'Musixmatch':
      return MusixmatchParser.parse(lyrics);
    default:
      return null;
  }
}
