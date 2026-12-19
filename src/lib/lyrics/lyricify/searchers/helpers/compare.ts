// TypeScript port of Lyricify Lyrics Helper Searchers/Helpers/CompareHelper.cs
// and Searchers/Helpers/MatchHelpers/{NameMatch,ArtistMatch,DurationMatch}.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
//
// Changes:
// - The partial static class becomes module functions; the `GetMatchScore`
//   extension overloads become `getNameMatchScore`, `getArtistMatchScore` and
//   `getDurationMatchScore`. The enums are string unions; C# `null` stays `null`.
// - `CompareTrack(ITrackMetadata, …)` is not ported: callers pass a
//   TrackMultiArtistMetadata (artists as a list) directly.
// - `ToLowerInvariant` is `toLowerCase()`, and the culture-sensitive
//   `string.StartsWith(string)` is the ordinal `startsWith`.
// - `ComputeTextSame` is evaluated once per comparison instead of up to four
//   times (it is a pure function, so the result is identical).
import { MatchType, type SearchResult, type TrackMultiArtistMetadata } from '../../models/index.ts';
import { toSC } from '../../helpers/general/chinese.ts';
import { computeTextSame, remove, removeDuoSpaces } from '../../helpers/general/string.ts';

export type NameMatchType = 'Perfect' | 'VeryHigh' | 'High' | 'Medium' | 'Low' | 'NoMatch';
export type ArtistMatchType = 'Perfect' | 'VeryHigh' | 'High' | 'Medium' | 'Low' | 'NoMatch';
export type DurationMatchType = 'Perfect' | 'VeryHigh' | 'High' | 'Medium' | 'Low' | 'NoMatch';

const isBlank = (s: string | null | undefined): s is null | undefined | '' => s == null || s.trim() === '';

// #region CompareTrack

/** `CompareHelper.CompareTrack` */
export function compareTrack(track: TrackMultiArtistMetadata, searchResult: SearchResult): MatchType {
  const trackMatch = compareName(track.title, searchResult.title);
  const artistMatch = compareArtist(track.artists, searchResult.artists);
  const albumMatch = compareName(track.album, searchResult.album);
  const albumArtistMatch = compareArtist(track.albumArtists, searchResult.albumArtists);
  const durationMatch = compareDuration(track.durationMs, searchResult.durationMs);

  let totalScore = 0;
  totalScore += getNameMatchScore(trackMatch);
  totalScore += getArtistMatchScore(artistMatch);
  totalScore += getNameMatchScore(albumMatch) * 0.4;
  totalScore += getArtistMatchScore(albumArtistMatch) * 0.2;
  totalScore += getDurationMatchScore(durationMatch);

  // 缺失的可选信息不参与评分，按可比较的字段重新分配权重
  const fullScore = (1 + 1 + 0.4 + 0.2 + 1) * 7;
  let availableScore = (1 + 1) * 7;
  if (albumMatch !== null) availableScore += 0.4 * 7;
  if (albumArtistMatch !== null) availableScore += 0.2 * 7;
  if (durationMatch !== null) availableScore += 7;
  totalScore *= fullScore / availableScore;

  if (totalScore > 21) return MatchType.Perfect;
  if (totalScore > 19) return MatchType.VeryHigh;
  if (totalScore > 17) return MatchType.High;
  if (totalScore > 15) return MatchType.PrettyHigh;
  if (totalScore > 11) return MatchType.Medium;
  if (totalScore > 8) return MatchType.Low;
  if (totalScore > 3) return MatchType.VeryLow;
  return MatchType.NoMatch;
}

/** `MatchTypeComparer.Compare` */
export function compareMatchType(x: MatchType, y: MatchType): number {
  return x === y ? 0 : x < y ? -1 : 1;
}

// #endregion

// #region NameMatch

function normalizeName(name: string): string {
  return removeDuoSpaces(
    toSC(name, true)
      .toLowerCase()
      .trim()
      .replaceAll('’', "'")
      .replaceAll('，', ',')
      .replaceAll('（', '(')
      .replaceAll('）', ')')
      .replaceAll('[', '(')
      .replaceAll(']', ')'),
  )
    .replaceAll(' (', '(')
    .replaceAll('( ', '(')
    .replaceAll(' )', ')');
}

function specialCompare(str1: string, str2: string, special: string): boolean {
  special = '(' + special;
  const c1 = str1.includes(special);
  const c2 = str2.includes(special);
  if (c1 && !c2 && str1.slice(0, str1.indexOf(special)).trim() === str2) return true;
  if (c2 && !c1 && str2.slice(0, str2.indexOf(special)).trim() === str1) return true;
  return false;
}

function singleSpecialCompare(str1: string, str2: string, special: string): boolean {
  special = '(' + special;
  return (
    str1.includes(special) &&
    str2.includes(special) &&
    str1.slice(0, str1.indexOf(special)).trim() === str2.slice(0, str2.indexOf(special)).trim()
  );
}

function duoSpecialCompare(str1: string, str2: string, special1: string, special2: string): boolean {
  special1 = '(' + special1;
  special2 = '(' + special2;
  if (
    str1.includes(special1) &&
    str2.includes(special2) &&
    str1.slice(0, str1.indexOf(special1)).trim() === str2.slice(0, str2.indexOf(special2)).trim()
  )
    return true;
  if (
    str1.includes(special2) &&
    str2.includes(special1) &&
    str1.slice(0, str1.indexOf(special2)).trim() === str2.slice(0, str2.indexOf(special1)).trim()
  )
    return true;
  return false;
}

function bracketsCompare(str1: string, str2: string): boolean {
  if (str1.includes('(') && !str2.includes('(') && str1.slice(0, str1.indexOf('(')).trim() === str2) return true;
  if (str2.includes('(') && !str1.includes('(') && str2.slice(0, str2.indexOf('(')).trim() === str1) return true;
  return false;
}

/** `CompareHelper.CompareName` */
export function compareName(name1: string | null | undefined, name2: string | null | undefined): NameMatchType | null {
  if (isBlank(name1) || isBlank(name2)) return null;

  name1 = normalizeName(name1);
  name2 = normalizeName(name2);
  if (name1 === name2) return 'Perfect';

  name1 = name1.replaceAll('acoustic version', 'acoustic');
  name2 = name2.replaceAll('acoustic version', 'acoustic');
  if (remove(name1.replaceAll(' - ', ' (').trim() + ')', ' ') === remove(name2.replaceAll(' - ', ' (').trim() + ')', ' '))
    return 'VeryHigh';

  if (specialCompare(name1, name2, 'deluxe')) return 'VeryHigh';
  if (specialCompare(name1, name2, 'explicit')) return 'VeryHigh';
  if (specialCompare(name1, name2, 'special edition')) return 'VeryHigh';
  if (specialCompare(name1, name2, 'bonus track')) return 'VeryHigh';
  if (specialCompare(name1, name2, 'feat')) return 'VeryHigh';
  if (specialCompare(name1, name2, 'with')) return 'VeryHigh';
  if (duoSpecialCompare(name1, name2, 'feat', 'explicit')) return 'High';
  if (duoSpecialCompare(name1, name2, 'with', 'explicit')) return 'High';
  if (singleSpecialCompare(name1, name2, 'feat')) return 'High';
  if (singleSpecialCompare(name1, name2, 'with')) return 'High';
  if (bracketsCompare(name1, name2)) return 'Medium';

  // 在同长度的情况下，判断解决异体字的问题
  let count = 0;
  if (name1.length === name2.length) {
    for (let i = 0; i < name1.length; i++) if (name1[i] === name2[i]) count++;
    if ((count / name1.length >= 0.8 && name1.length >= 4) || (count / name1.length >= 0.5 && name1.length >= 2 && name1.length <= 3))
      return 'High';
  }

  const same = computeTextSame(name1, name2, true);
  if (same > 90) return 'VeryHigh';
  if (same > 80) return 'High';
  if (same > 68) return 'Medium';
  if (same > 55) return 'Low';
  return 'NoMatch';
}

/** `GetMatchScore(this NameMatchType?)` */
export function getNameMatchScore(matchType: NameMatchType | null | undefined): number {
  switch (matchType) {
    case 'Perfect':
      return 7;
    case 'VeryHigh':
      return 6;
    case 'High':
      return 5;
    case 'Medium':
      return 4;
    case 'Low':
      return 2;
    default:
      return 0;
  }
}

// #endregion

// #region ArtistMatch

/** `CompareHelper.CompareArtist` */
export function compareArtist(
  artist1: readonly string[] | null | undefined,
  artist2: readonly string[] | null | undefined,
): ArtistMatchType | null {
  if (artist1 == null || artist2 == null) return null;
  const list1 = artist1.filter((artist) => !isBlank(artist));
  const list2 = artist2.filter((artist) => !isBlank(artist));
  if (list1.length === 0 || list2.length === 0) return null;

  // 预处理：转小写 & 中文转换
  for (let i = 0; i < list1.length; i++) list1[i] = toSC(list1[i].toLowerCase(), true);
  for (let i = 0; i < list2.length; i++) list2[i] = toSC(list2[i].toLowerCase(), true);

  // 比较匹配数量
  let count = 0;
  for (const art of list2) if (list1.includes(art)) count++;

  if (count === list1.length && list1.length === list2.length) return 'Perfect';
  if ((count + 1 >= list1.length && list1.length >= 2) || (list1.length > 6 && count / list1.length > 0.8)) return 'VeryHigh';
  if (count === 1 && list1.length === 1 && list2.length === 2) return 'High';
  // As in the C#: list2 is lower-cased above, so "Various" can only match "群星".
  if (list1.length > 5 && (list2[0].includes('Various') || list2[0].includes('群星'))) return 'VeryHigh';
  if (list1.length > 7 && list2.length > 7 && count / list1.length > 0.66) return 'High';
  if (list1.length === 1 && list2.length > 1 && list1[0].startsWith(list2[0])) return 'High';
  if (list1.length === 1 && list2.length > 1 && list2[0].length > 3 && list1[0].includes(list2[0])) return 'High';
  if (list1.length === 1 && list2.length > 1 && list2[0].length > 1 && list1[0].includes(list2[0])) return 'Medium';
  if (count === 1 && list1.length === 1 && list2.length >= 3) return 'Medium';
  if (count >= 2) return 'Low';
  return 'NoMatch';
}

/** `GetMatchScore(this ArtistMatchType?)` */
export function getArtistMatchScore(matchType: ArtistMatchType | null | undefined): number {
  switch (matchType) {
    case 'Perfect':
      return 7;
    case 'VeryHigh':
      return 6;
    case 'High':
      return 5;
    case 'Medium':
      return 4;
    case 'Low':
      return 2;
    default:
      return 0;
  }
}

// #endregion

// #region DurationMatch

/** `CompareHelper.CompareDuration`, milliseconds */
export function compareDuration(duration1: number | null | undefined, duration2: number | null | undefined): DurationMatchType | null {
  if (duration1 == null || duration2 == null || duration1 === 0 || duration2 === 0) return null;
  const diff = Math.abs(duration1 - duration2);
  if (diff === 0) return 'Perfect';
  if (diff < 300) return 'VeryHigh';
  if (diff < 700) return 'High';
  if (diff < 1500) return 'Medium';
  if (diff < 3500) return 'Low';
  return 'NoMatch';
}

/** `GetMatchScore(this DurationMatchType?)` */
export function getDurationMatchScore(matchType: DurationMatchType | null | undefined): number {
  switch (matchType) {
    case 'Perfect':
      return 7;
    case 'VeryHigh':
      return 6;
    case 'High':
      return 5;
    case 'Medium':
      return 4;
    case 'Low':
      return 2;
    default:
      return 0;
  }
}

// #endregion
