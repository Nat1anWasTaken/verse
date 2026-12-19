// TypeScript port of Lyricify Lyrics Helper Searchers/Searcher.cs (the
// track-to-results logic shared by every searcher) and Searchers/Searchers.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
//
// Changes:
// - The abstract class becomes functions that take the searcher's keyword
//   search (`SearchForResults(string)`) as `searchByString`.
// - Results are sorted with JavaScript's stable sort; C#'s List.Sort is
//   unstable, so the order of results with equal match types may differ.
// - Behaviour kept as in the C#, including that the title-only query built
//   on the second pass is never sent (the loop ends at level 3 first).
import { MatchType, type SearcherName, type SearchResult, type TrackMultiArtistMetadata } from '../models/index.ts';
import { compareTrack } from './helpers/compare.ts';

/** `Searchers.Searchers`, in the C# declaration order. */
export const SEARCHERS: readonly SearcherName[] = [
  'QQMusic',
  'Netease',
  'Kugou',
  'Musixmatch',
  'SodaMusic',
  'AppleMusic',
  'Spotify',
  'LRCLIB',
];

/** One searcher's keyword search: `Searcher.SearchForResults(string searchString)`. */
export type SearchByString = (searchString: string) => Promise<SearchResult[] | null | undefined>;

/** `ITrackMetadata.Artist` of a TrackMultiArtistMetadata. */
const artistString = (track: TrackMultiArtistMetadata) => track.artists.join(', ');

/** `Searcher.SearchForResults(ITrackMetadata track, bool fullSearch)` */
export async function searchForResults(
  track: TrackMultiArtistMetadata,
  searchByString: SearchByString,
  fullSearch = false,
): Promise<SearchResult[]> {
  const artist = artistString(track).replaceAll(', ', ' ');
  let searchString = `${track.title ?? ''} ${artist} ${track.album ?? ''}`.replaceAll(' - ', ' ').trim();

  const searchResults: SearchResult[] = [];
  let level = 1;
  do {
    const results = await searchByString(searchString);
    if (results && results.length > 0) searchResults.push(...results);

    let newTitle = track.title;
    if (newTitle?.includes('(feat.')) newTitle = newTitle.slice(0, newTitle.indexOf('(feat.')).trim();
    if (newTitle?.includes(' - feat.')) newTitle = newTitle.slice(0, newTitle.indexOf(' - feat.')).trim();

    if (fullSearch || !results || results.length === 0) {
      const newSearchString =
        level === 1
          ? `${newTitle ?? ''} ${artist}`.replaceAll(' - ', ' ').trim()
          : level === 2
            ? `${newTitle ?? ''}`.replaceAll(' - ', ' ').trim()
            : '';
      if (newSearchString !== searchString) searchString = newSearchString;
      else break;
    } else {
      break;
    }
  } while (++level < 3);

  for (const result of searchResults) result.matchType = compareTrack(track, result);
  searchResults.sort((x, y) => (y.matchType as number) - (x.matchType as number));
  return searchResults;
}

/**
 * `Searcher.SearchForResult(ITrackMetadata track)` and, with `minimumMatch`,
 * `SearchForResult(ITrackMetadata track, MatchType minimumMatch)`.
 */
export async function searchForResult(
  track: TrackMultiArtistMetadata,
  searchByString: SearchByString,
  minimumMatch?: MatchType,
): Promise<SearchResult | null> {
  let search = await searchForResults(track, searchByString);

  if (minimumMatch === undefined) {
    // 没有搜到时，尝试完整搜索
    if (search.length === 0) search = await searchForResults(track, searchByString, true);
    // 仍然没有搜到，直接返回 null
    if (search.length === 0) return null;
    return search[0];
  }

  // 没有搜到时，尝试完整搜索
  if (search.length === 0 || (search[0].matchType as number) < minimumMatch) search = await searchForResults(track, searchByString, true);
  // 仍然没有搜到，直接返回 null
  if (search.length === 0) return null;
  return (search[0].matchType as number) >= minimumMatch ? search[0] : null;
}

export { MatchType };
