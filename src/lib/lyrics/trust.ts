// Whether a search hit is the recording being played. Not a port.
//
// Lyricify's match score adds up title, artists, album and duration, so a hit
// whose artist is only written differently ("Kenshi Yonezu" on Spotify,
// 米津玄師 on NetEase) scores 0 for the artist and stops at PrettyHigh, below a
// strong match. A lower threshold isn't the answer: another song from the same
// album with a similar duration gets the same score. This looks at which
// fields agree instead.
import { MatchType, type SearchResult, type TrackMultiArtistMetadata } from './lyricify/models/index.ts';
import { compareArtist, compareDuration, compareName } from './lyricify/searchers/helpers/compare.ts';

const oneOf = <T>(value: T | null, ...accepted: T[]) => value !== null && accepted.includes(value);
/** Has a letter outside the Latin script (kanji, kana, hangul, Cyrillic…). */
const nonLatin = (names: readonly string[]) => /(?!\p{Script=Latin})\p{L}/u.test(names.join(' '));

/**
 * A hit below a strong match that is still the same recording: the title
 * agrees and the duration is close, and so does the artist or the album.
 *
 * With only the album agreeing, the artist must plausibly be another spelling
 * of the same name. Two different names in Latin letters are two artists,
 * usually a cover released under the original's album name.
 */
export function sameRecording(track: TrackMultiArtistMetadata, hit: SearchResult): boolean {
  if ((hit.matchType ?? MatchType.NoMatch) < MatchType.PrettyHigh) return false;
  if (!oneOf(compareName(track.title, hit.title), 'Perfect', 'VeryHigh')) return false;
  if (!oneOf(compareDuration(track.durationMs, hit.durationMs), 'Perfect', 'VeryHigh', 'High', 'Medium')) return false;
  if (oneOf(compareArtist(track.artists, hit.artists), 'Perfect', 'VeryHigh', 'High')) return true;
  return oneOf(compareName(track.album, hit.album), 'Perfect', 'VeryHigh') && (nonLatin(track.artists) || nonLatin(hit.artists));
}
