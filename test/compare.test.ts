import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MatchType, type SearchResult, type TrackMultiArtistMetadata } from '../src/lib/lyrics/lyricify/models/index.ts';
import {
  compareArtist,
  compareDuration,
  compareName,
  compareTrack,
  getArtistMatchScore,
  getDurationMatchScore,
  getNameMatchScore,
} from '../src/lib/lyrics/lyricify/searchers/helpers/compare.ts';
import { searchForResult, searchForResults } from '../src/lib/lyrics/lyricify/searchers/searcher.ts';
import { toSC, toTC, t2s, s2t, convertToSimplifiedChinese } from '../src/lib/lyrics/lyricify/helpers/general/chinese.ts';
import { artistNamePairs, chineselizeArtist, toChineselizeArtists } from '../src/lib/lyrics/lyricify/searchers/helpers/artist.ts';

const result = (r: Partial<SearchResult>): SearchResult => ({ searcher: 'QQMusic', id: '1', title: '', artists: [], ...r });
const track = (t: Partial<TrackMultiArtistMetadata>): TrackMultiArtistMetadata => ({ artists: [], albumArtists: [], ...t });

test('chinese conversion', () => {
  assert.equal(toSC('晴天 周杰倫'), '晴天 周杰伦');
  assert.equal(toSC('後來'), '后来');
  assert.equal(convertToSimplifiedChinese('愛情'), '爱情');
  assert.equal(toTC('爱情'), '愛情');
  assert.equal(t2s('龍'), '龙');
  assert.equal(s2t('龙'), '龍');
  // force applies the library's extra replacements
  assert.equal(toSC('藉口', true), '借口');
  // Non-Chinese text is untouched, surrogate pairs and combining marks survive
  assert.equal(toSC('Café 😀 e\u0301'), 'Café 😀 e\u0301');
  assert.equal(toSC(null), '');
  assert.equal(toSC(''), '');
});

test('compareName', () => {
  assert.equal(compareName('Yellow', 'Yellow'), 'Perfect');
  assert.equal(compareName('Yellow', 'yellow '), 'Perfect');
  // Traditional vs Simplified
  assert.equal(compareName('晴天', '晴天'), 'Perfect');
  assert.equal(compareName('後來', '后来'), 'Perfect');
  assert.equal(compareName('說好的幸福呢', '说好的幸福呢'), 'Perfect');
  // " - Live" vs "(Live)": the C# " - " → " (" rule only helps when both sides use it,
  // so this falls through to the text similarity (LCS 10/13 ≈ 77)
  assert.equal(compareName('Yellow - Live', 'Yellow (Live)'), 'Medium');
  assert.equal(compareName('Yellow - Live', 'Yellow - Live '), 'Perfect');
  // [] → ()
  assert.equal(compareName('Song [Deluxe]', 'Song (Deluxe)'), 'Perfect');
  // Special suffixes on one side only
  assert.equal(compareName('Paradise (Deluxe Edition)', 'Paradise'), 'VeryHigh');
  assert.equal(compareName('Hymn (feat. Beyoncé)', 'Hymn'), 'VeryHigh');
  assert.equal(compareName('A (feat. X)', 'A (feat. Y)'), 'High');
  assert.equal(compareName('A (feat. X)', 'A (Explicit)'), 'High');
  // A remaster suffix after " - " is not bracketed, so only similarity applies
  assert.equal(compareName('Yellow - Remastered 2011', 'Yellow'), 'NoMatch');
  assert.equal(compareName('Yellow (Remastered 2011)', 'Yellow'), 'Medium');
  // Same length, a variant character
  assert.equal(compareName('Lovers', 'Lovres'), 'High');
  assert.equal(compareName('Yellow', 'Something Else'), 'NoMatch');
  assert.equal(compareName('', 'Yellow'), null);
  assert.equal(compareName('Yellow', undefined), null);
});

test('compareArtist', () => {
  assert.equal(compareArtist(['Coldplay'], ['coldplay']), 'Perfect');
  assert.equal(compareArtist(['周杰倫'], ['周杰伦']), 'Perfect');
  assert.equal(compareArtist(['Coldplay', 'Rihanna'], ['Coldplay']), 'VeryHigh');
  assert.equal(compareArtist(['Coldplay'], ['Coldplay', 'Rihanna']), 'High');
  // StartsWith is checked before the "count == 1, three or more" rule
  assert.equal(compareArtist(['Coldplay'], ['Coldplay', 'Rihanna', 'Beyoncé']), 'High');
  assert.equal(compareArtist(['Chris Martin'], ['Coldplay', 'Chris Martin', 'Rihanna']), 'Medium');
  assert.equal(compareArtist(['Coldplay'], ['Muse']), 'NoMatch');
  assert.equal(compareArtist(['A', 'B', 'C', 'D', 'E', 'F'], ['群星']), 'VeryHigh');
  assert.equal(compareArtist([], ['Muse']), null);
  assert.equal(compareArtist(['  '], ['Muse']), null);
  assert.equal(compareArtist(['Muse'], undefined), null);
});

test('compareDuration', () => {
  assert.equal(compareDuration(266000, 266000), 'Perfect');
  assert.equal(compareDuration(266000, 266299), 'VeryHigh');
  assert.equal(compareDuration(266000, 266300), 'High');
  assert.equal(compareDuration(266000, 265400), 'High');
  assert.equal(compareDuration(266000, 264600), 'Medium');
  assert.equal(compareDuration(266000, 268000), 'Low');
  assert.equal(compareDuration(266000, 270000), 'NoMatch');
  assert.equal(compareDuration(0, 266000), null);
  assert.equal(compareDuration(undefined, 266000), null);
});

test('scores', () => {
  assert.deepEqual(
    (['Perfect', 'VeryHigh', 'High', 'Medium', 'Low', 'NoMatch', null] as const).map(getNameMatchScore),
    [7, 6, 5, 4, 2, 0, 0],
  );
  assert.equal(getArtistMatchScore('High'), 5);
  assert.equal(getDurationMatchScore(null), 0);
});

test('compareTrack', () => {
  const yellow = track({ title: 'Yellow', artists: ['Coldplay'], album: 'Parachutes', albumArtists: ['Coldplay'], durationMs: 266773 });
  assert.equal(
    compareTrack(
      yellow,
      result({ title: 'Yellow', artists: ['Coldplay'], album: 'Parachutes', albumArtists: ['Coldplay'], durationMs: 266773 }),
    ),
    MatchType.Perfect,
  );
  // Missing optional fields are re-weighted, not penalised
  assert.equal(compareTrack(yellow, result({ title: 'Yellow', artists: ['Coldplay'], durationMs: 266800 })), MatchType.Perfect);
  // Title + artist only, no duration: (7+7) * 25.2/14 = 25.2
  assert.equal(
    compareTrack(track({ title: 'Yellow', artists: ['Coldplay'] }), result({ title: 'Yellow', artists: ['Coldplay'] })),
    MatchType.Perfect,
  );
  // Live version, two seconds off: (4 + 7 + 2) * 25.2/21 = 15.6
  assert.equal(
    compareTrack(
      track({ title: 'Yellow - Live', artists: ['Coldplay'], durationMs: 266000 }),
      result({ title: 'Yellow (Live)', artists: ['Coldplay'], durationMs: 268000 }),
    ),
    MatchType.PrettyHigh,
  );
  // Traditional title on Spotify, Simplified on QQ
  assert.equal(
    compareTrack(
      track({ title: '晴天', artists: ['周杰倫'], durationMs: 269000 }),
      result({ title: '晴天', artists: ['周杰伦'], durationMs: 269000 }),
    ),
    MatchType.Perfect,
  );
  // Same name, different song length and artist
  assert.equal(
    compareTrack(yellow, result({ title: 'Yellow', artists: ['Someone Else'], album: 'Other', durationMs: 190000 })),
    MatchType.VeryLow,
  );
  assert.equal(compareTrack(yellow, result({ title: 'Clocks', artists: ['Muse'], durationMs: 190000 })), MatchType.NoMatch);
});

test('searchForResults: query building, retries and sorting', async () => {
  const t = track({
    title: 'Hymn for the Weekend (feat. Beyoncé)',
    artists: ['Coldplay', 'Beyoncé'],
    album: 'A Head Full of Dreams',
    durationMs: 258000,
  });
  const queries: string[] = [];
  const hits = [
    result({ id: 'b', title: 'Hymn for the Weekend', artists: ['Coldplay'], durationMs: 258100 }),
    result({
      id: 'a',
      title: 'Hymn for the Weekend (feat. Beyoncé)',
      artists: ['Coldplay', 'Beyoncé'],
      album: 'A Head Full of Dreams',
      durationMs: 258000,
    }),
    result({ id: 'c', title: 'Something Else', artists: ['Muse'], durationMs: 100000 }),
  ];
  // The first query (title + artists + album) finds nothing; the second (title without feat. + artists) does.
  const search = async (q: string) => {
    queries.push(q);
    return queries.length === 1 ? [] : hits.map((h) => ({ ...h }));
  };
  const results = await searchForResults(t, search);
  assert.deepEqual(queries, [
    'Hymn for the Weekend (feat. Beyoncé) Coldplay Beyoncé A Head Full of Dreams',
    'Hymn for the Weekend Coldplay Beyoncé',
  ]);
  // a and b both score Perfect (b: (6 + 6 + 6) * 25.2/21 = 21.6); the stable sort keeps their order
  assert.deepEqual(
    results.map((r) => r.id),
    ['b', 'a', 'c'],
  );
  assert.equal(results[0].matchType, MatchType.Perfect);
  assert.equal(results[1].matchType, MatchType.Perfect);
  assert.equal(results[2].matchType, MatchType.NoMatch);
});

test('searchForResults: as in the C#, the title-only query is never sent', async () => {
  const queries: string[] = [];
  const results = await searchForResults(track({ title: 'A - B', artists: ['X'], album: 'Y' }), async (q) => (queries.push(q), null));
  assert.deepEqual(queries, ['A B X Y', 'A B X']);
  assert.deepEqual(results, []);
});

test('searchForResults: fullSearch keeps searching after hits', async () => {
  const queries: string[] = [];
  await searchForResults(
    track({ title: 'Yellow', artists: ['Coldplay'], album: 'Parachutes' }),
    async (q) => (queries.push(q), [result({ title: 'Yellow' })]),
    true,
  );
  assert.deepEqual(queries, ['Yellow Coldplay Parachutes', 'Yellow Coldplay']);
});

test('searchForResult with minimumMatch', async () => {
  const t = track({ title: 'Yellow', artists: ['Coldplay'], durationMs: 266000 });
  const weak = async () => [result({ title: 'Yellow', artists: ['Muse'], durationMs: 300000 })];
  assert.equal(await searchForResult(t, weak, MatchType.Medium), null);
  assert.equal((await searchForResult(t, weak))?.artists[0], 'Muse');
  const good = async () => [result({ title: 'Yellow', artists: ['Coldplay'], durationMs: 266000 })];
  assert.equal((await searchForResult(t, good, MatchType.High))?.matchType, MatchType.Perfect);
  assert.equal(await searchForResult(t, async () => null), null);
});

test('artist helper', () => {
  assert.equal(artistNamePairs().length, 2077);
  assert.equal(chineselizeArtist('Jay Chou'), '周杰倫');
  assert.equal(chineselizeArtist('Coldplay'), 'Coldplay');
  assert.equal(chineselizeArtist(' '), '');
  assert.deepEqual(toChineselizeArtists(['Jay Chou', 'Mayday']), ['周杰倫', '五月天']);
});
