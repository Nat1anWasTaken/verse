// Parser tests against real responses (fixtures fetched from QQ Music, KuGou
// and NetEase in December 2026, trimmed) and the timing edge cases from the
// lyrics guide. Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseLyricDownloadResponse } from '../src/lib/lyrics/lyricify/decrypter/qrc-helper.ts';
import * as Qrc from '../src/lib/lyrics/lyricify/parsers/qrc.ts';
import * as Krc from '../src/lib/lyrics/lyricify/parsers/krc.ts';
import * as Yrc from '../src/lib/lyrics/lyricify/parsers/yrc.ts';
import * as Lrc from '../src/lib/lyrics/lyricify/parsers/lrc.ts';
import * as LyricifySyllable from '../src/lib/lyrics/lyricify/parsers/lyricify-syllable.ts';
import * as LyricifyLines from '../src/lib/lyrics/lyricify/parsers/lyricify-lines.ts';
import * as Spotify from '../src/lib/lyrics/lyricify/parsers/spotify.ts';
import * as Musixmatch from '../src/lib/lyrics/lyricify/parsers/musixmatch.ts';
import { parseLyrics } from '../src/lib/lyrics/lyricify/helpers/parse.ts';
import { getLyricsTypes } from '../src/lib/lyrics/lyricify/helpers/type.ts';
import { checkInfoLines, getHeadingInfoLinesCount } from '../src/lib/lyrics/lyricify/helpers/optimization/info-lines.ts';
import { standardizeYrcLyrics } from '../src/lib/lyrics/lyricify/helpers/optimization/yrc.ts';
import { standardizeMusixmatchLyrics } from '../src/lib/lyrics/lyricify/helpers/optimization/musixmatch.ts';
import { downgradeToLineSynced } from '../src/lib/lyrics/lyricify/helpers/optimization/sync-downgrade.ts';
import { clean } from '../src/lib/lyrics/lyricify/helpers/optimization/explicit.ts';
import { computeTextSame, getMillisecondsFromString, removeFrontBackBrackets } from '../src/lib/lyrics/lyricify/helpers/general/string.ts';
import { toSyncedLyrics, toSyllables } from '../src/lib/lyrics/convert.ts';
import { syllableLine } from '../src/lib/lyrics/lyricify/models/index.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const words = (line: { syllables?: { text: string; startTime: number; endTime: number }[] }) =>
  line.syllables!.map((s) => [s.text, s.startTime, s.endTime]);

test('QQ lyric_download response decrypts to QRC (end to end)', async () => {
  const r = await parseLyricDownloadResponse(fixture('qq-97773-lyric-download.xml'));
  assert.ok(r);
  assert.ok(r.lyrics.startsWith('[ti:晴天]'));
  assert.equal(r.trans, '');
  const data = Qrc.parse(r.lyrics);
  assert.equal(data.trackMetadata?.title, '晴天');
  assert.equal(data.trackMetadata?.artist, '周杰伦');
  assert.ok(data.lines!.length > 30);
});

test('QQ: padded DES output (bytes after the zlib stream) and a translation', async () => {
  // 2156514 is Coldplay's "Yellow": its decrypted buffer has bytes after the
  // compressed stream, which .NET ignores and DecompressionStream rejects.
  const r = await parseLyricDownloadResponse(fixture('qq-2156514-lyric-download.xml'));
  assert.ok(r);
  assert.match(r.lyrics, /^\[ti:Yellow\]/);
  assert.match(r.trans, /\[00:33\.58\]仰望天上的星星/);
  assert.ok(Qrc.parse(r.lyrics).lines!.some((l) => l.text.startsWith('Look at the stars')));
});

test('QRC: absolute times, lazy text keeps "(" timed on its own', () => {
  const data = Qrc.parse(fixture('qrc-qingtian.qrc'));
  assert.deepEqual(data.file?.additionalInfo?.attributes?.slice(0, 2), [
    ['ti', '晴天'],
    ['ar', '周杰伦'],
  ]);
  const first = data.lines![0];
  assert.equal(first.startTime, 0);
  assert.deepEqual(words(first).slice(0, 2), [
    ['晴', 0, 160],
    ['天', 160, 320],
  ]);
  assert.ok(words(first).some(([t, s]) => t === '(' && s === 1440));
  const second = data.lines![1];
  assert.deepEqual(words(second)[0], ['词', 2250, 2700]);
  // Synthetic case from the guide: the second token starts at 1300, not 1000 + 1300.
  const l = Qrc.parseLyricsLine('[1000,900]Hi(1000,300) there(1300,600)')!;
  assert.deepEqual(words(l), [
    ['Hi', 1000, 1300],
    [' there', 1300, 1900],
  ]);
});

test('KRC: word offsets are relative to the line start; hash and translation are read', () => {
  const l = Krc.parseLyricsLine('[5000,1000]<0,400,0>Hi<400,600,0> there')!;
  assert.deepEqual(words(l), [
    ['Hi', 5000, 5400],
    [' there', 5400, 6000],
  ]);
  const data = Krc.parse(fixture('krc-yellow.krc'));
  assert.equal(data.file?.additionalInfo?.hash, '2b5eb4b34d7caba68eba4a22d98632ff');
  assert.equal(data.trackMetadata?.title, 'Yellow');
  assert.deepEqual(words(data.lines![0]), [
    ['Coldplay ', 0, 2796],
    ['- ', 2796, 5592],
    ['Yellow', 5592, 8388],
  ]);
  assert.equal(data.lines![4].translations?.zh, '仰望夜空');
  assert.deepEqual(data.lines![0].translations, { zh: ' ' }); // " " is not empty, so the C# keeps it
});

test('YRC: absolute times, credits as JSON lines', () => {
  const l = Yrc.parseOnlyLyrics('[1000,900](1000,300,0)Hi(5400,600,0) there')[0];
  assert.deepEqual(words(l), [
    ['Hi', 1000, 1300],
    [' there', 5400, 6000],
  ]);
  const data = Yrc.parse(fixture('yrc-yellow.yrc'));
  const look = data.lines!.find((x) => x.text.startsWith('Look at'))!;
  assert.deepEqual(words(look)[0], ['Look ', 33520, 33940]);
  const withCredits = Yrc.parse('{"t":0,"c":[{"tx":"作词: "},{"tx":"Chris"},{"tx":"/"},{"tx":"Guy"}]}\n[1000,500](1000,500,0)Hi\n');
  assert.equal(withCredits.file?.syncTypes, 'MixedSynced');
  assert.deepEqual(withCredits.writers, ['Chris', 'Guy']);
  assert.equal(withCredits.lines![0].text, '作词: Chris/Guy');
  assert.equal(withCredits.lines![1].text, 'Hi');
});

test('LRC: multiple stamps, fractions, offset, sorting', () => {
  const data = Lrc.parse('[ti:T]\n[offset:500]\n[00:03.50][00:01.00]twice\n[00:02.5]half\n[00:04.123]milli\n[01:00]minute\n');
  assert.equal(data.trackMetadata?.title, 'T');
  assert.deepEqual(
    data.lines!.map((l) => [l.text, l.startTime]),
    [
      ['twice', 500],
      ['half', 2000],
      ['twice', 3000],
      ['milli', 3623],
      ['minute', 59500],
    ],
  );
  // ParseLyrics ignores [offset:]
  assert.deepEqual(
    Lrc.parseLyrics('[offset:500]\n[00:01.05]a\n[00:00.5]b').map((l) => [l.text, l.startTime]),
    [
      ['b', 500],
      ['a', 1050],
    ],
  );
  const ne = Lrc.parse(fixture('lrc-yellow-netease.lrc'));
  assert.ok(ne.lines!.length > 5);
  assert.ok(ne.lines!.every((l, i, a) => i === 0 || a[i - 1].startTime! <= l.startTime!));
});

test('Lyricify Syllable: alignment, background lines, bracketed last line', () => {
  const data = LyricifySyllable.parse(
    '[type:LyricifySyllable]\n[4]Hi (1000,300)there(1300,600)\n[8](oh)(1400,500)\n[5]Yo (2000,300)\n[0](last)(3000,200)',
  );
  assert.equal(data.lines!.length, 2);
  assert.equal(data.lines![0].lyricsAlignment, 'Left');
  assert.equal(data.lines![0].subLine?.text, '(oh)');
  assert.equal(data.lines![1].lyricsAlignment, 'Right');
  assert.equal(data.lines![1].subLine?.text, '(last)');
  const lines = LyricifyLines.parse('[type:LyricifyLines]\n[offset:100]\n[1000,2000]Hello\n[2500,3000]World');
  assert.deepEqual(
    lines.lines!.map((l) => [l.text, l.startTime, l.endTime]),
    [
      ['Hello', 900, 1900],
      ['World', 2400, 2900],
    ],
  );
});

test('Spotify and Musixmatch JSON', () => {
  const sp = Spotify.parse(
    JSON.stringify({
      lyrics: {
        syncType: 'SYLLABLE_SYNCED',
        provider: 'MusixMatch',
        lines: [
          {
            startTimeMs: '1000',
            endTimeMs: '0',
            words: 'Hi there',
            syllables: [
              { startTimeMs: '1000', endTimeMs: '1300', numChars: '3' },
              { startTimeMs: 1300, endTimeMs: 1900, numChars: 5 },
            ],
          },
        ],
      },
    }),
  )!;
  assert.equal(sp.file?.syncTypes, 'SyllableSynced');
  assert.equal(sp.file?.additionalInfo?.provider, 'MusixMatch');
  assert.deepEqual(words(sp.lines![0]), [
    ['Hi ', 1000, 1300],
    ['there', 1300, 1900],
  ]);
  const rich = [
    {
      ts: 12.5,
      te: 14.0,
      x: 'Hi there',
      l: [
        { c: 'Hi', o: 0 },
        { c: ' ', o: 0.4 },
        { c: 'there', o: 0.5 },
      ],
    },
  ];
  const mx = Musixmatch.parse(
    JSON.stringify({
      message: {
        body: {
          macro_calls: {
            'track.richsync.get': {
              message: { header: { status_code: 200 }, body: { richsync: { richsync_body: JSON.stringify(rich) } } },
            },
          },
        },
      },
    }),
  )!;
  assert.deepEqual(words(mx.lines![0]), [
    ['Hi', 12500, 12900],
    [' ', 12900, 13000],
    ['there', 13000, 14000],
  ]);
  standardizeMusixmatchLyrics(mx.lines!);
  assert.deepEqual(words(mx.lines![0]), [
    ['Hi ', 12500, 12900],
    ['there', 13000, 14000],
  ]);
  const lrc = Musixmatch.parse(
    JSON.stringify({
      message: {
        body: {
          macro_calls: {
            'track.richsync.get': { message: { header: { status_code: 404 } } },
            'track.subtitles.get': {
              message: {
                header: { status_code: 200 },
                body: { subtitle_list: [{ subtitle: { subtitle_body: '[00:01.00]a\n[00:02.00]b', subtitle_language: 'en' } }] },
              },
            },
          },
        },
      },
    }),
  )!;
  assert.equal(lrc.file?.syncTypes, 'LineSynced');
  assert.deepEqual(lrc.trackMetadata?.language, ['en']);
});

test('format detection and ParseHelper', () => {
  assert.equal(getLyricsTypes(fixture('qrc-qingtian.qrc')), 'Qrc');
  assert.equal(getLyricsTypes(fixture('krc-yellow.krc')), 'Krc');
  assert.equal(getLyricsTypes(fixture('yrc-yellow.yrc')), 'Yrc');
  assert.equal(getLyricsTypes(fixture('lrc-yellow-netease.lrc')), 'Lrc');
  assert.equal(getLyricsTypes('[type:LyricifyLines]\n[0,100]x'), 'LyricifyLines');
  assert.equal(getLyricsTypes('[4]x(0,100)'), 'LyricifySyllable');
  assert.equal(
    getLyricsTypes('<?xml version="1.0"?><QrcInfos><LyricInfo><Lyric_1 LyricContent="[0,1]a(0,1)"/></LyricInfo></QrcInfos>'),
    'QrcFull',
  );
  assert.equal(getLyricsTypes('<tt xmlns="http://www.w3.org/ns/ttml"><body/></tt>'), 'Ttml');
  assert.equal(getLyricsTypes('{"lyrics":{"syncType":"LINE_SYNCED","lines":[]}}'), 'Spotify');
  assert.equal(getLyricsTypes('just text'), 'Unknown');
  assert.equal(parseLyrics(fixture('krc-yellow.krc'))?.file?.type, 'Krc');
  assert.equal(parseLyrics('<tt xmlns="http://www.w3.org/ns/ttml"><body/></tt>'), null);
});

test('info lines: credits at the top are flagged', () => {
  const qrc = Qrc.parse(fixture('qrc-qingtian.qrc'));
  const flags = checkInfoLines(qrc.lines!, { title: '晴天', artists: ['周杰伦'], albumArtists: [] });
  // "晴天 - 周杰伦 (Jay Chou)", then 词/曲/编曲/制作人/合声/合声编写… credit lines
  assert.equal(flags[0], true);
  assert.ok(flags.slice(1, 6).every(Boolean));
  const firstLyric = flags.indexOf(false);
  assert.ok(firstLyric > 5);
  assert.ok(!/[:：]/.test(qrc.lines![firstLyric].text), qrc.lines![firstLyric].text);
  const yrc = Yrc.parse(fixture('yrc-yellow.yrc'));
  assert.equal(getHeadingInfoLinesCount(yrc.lines!, { title: 'Yellow', artist: 'Coldplay' }), 3);
});

test('optimization helpers', () => {
  const line = syllableLine([
    { text: 'Hi', startTime: 0, endTime: 1 },
    { text: ' ', startTime: 1, endTime: 2 },
    { text: '', startTime: 2, endTime: 3 },
    { text: 'you', startTime: 3, endTime: 4 },
    { text: '!', startTime: 4, endTime: 5 },
    { text: ' ', startTime: 5, endTime: 6 },
  ]);
  standardizeYrcLyrics([line]);
  assert.deepEqual(
    line.syllables!.map((s) => s.text),
    ['Hi ', 'you!'],
  );
  const down = downgradeToLineSynced(
    syllableLine([
      { text: 'a', startTime: 10, endTime: 20 },
      { text: 'b', startTime: 20, endTime: 30 },
    ]),
  );
  assert.deepEqual([down.text, down.startTime, down.endTime, down.syllables], ['ab', 10, 30, undefined]);
  assert.equal(clean('Damn this ass', false), 'D**n this a*s');
  assert.equal(computeTextSame('abcd', 'abed'), 75);
  assert.equal(getMillisecondsFromString('01:02.5'), 62005);
  assert.equal(removeFrontBackBrackets(' (oh) '), 'oh');
});

test('convert: whitespace ends words, times become seconds, ends are filled in', () => {
  assert.deepEqual(
    toSyllables([
      { text: 'Hi', startTime: 1000, endTime: 1300 },
      { text: ' ', startTime: 1300, endTime: 1400 },
      { text: 'the', startTime: 1400, endTime: 1600 },
      { text: 're', startTime: 1600, endTime: 1800 },
      { text: ' friend ', startTime: 1800, endTime: 2000 },
      { text: '', startTime: 2000, endTime: 2000 },
    ]),
    [
      { text: 'Hi ', start: 1, end: 1.3 },
      { text: 'the', start: 1.4, end: 1.6 },
      { text: 're ', start: 1.6, end: 1.8 },
      { text: 'friend', start: 1.8, end: 2 },
    ],
  );
  const krc = toSyncedLyrics(Krc.parse(fixture('krc-yellow.krc')))!;
  assert.equal(krc.sync, 'word');
  assert.deepEqual(
    krc.lyrics!.lines[0].syllables.map((s) => s.text),
    ['Coldplay ', '- ', 'Yellow'],
  );
  const lrc = toSyncedLyrics(Lrc.parse('[00:01.00]a\n[00:30.00]b\n[00:31.00]\n'))!;
  assert.equal(lrc.sync, 'line');
  assert.deepEqual(
    lrc.lyrics!.lines.map((l) => [l.text, l.start, l.end]),
    [
      ['a', 1, 11], // capped at start + 10 s
      ['b', 30, 35], // last line: start + 5 s
    ],
  );
  const bg = toSyncedLyrics(LyricifySyllable.parse('[4]Hi(1000,300)\n[8](oh)(1400,500)'))!;
  assert.deepEqual(bg.lyrics!.lines[0].background, [{ text: 'oh', start: 1.4, end: 1.9 }]);
  const right = toSyncedLyrics(LyricifySyllable.parse('[2]Yo(1000,300)'))!;
  assert.equal(right.lyrics!.lines[0].align, 'end');
  const plain = toSyncedLyrics({
    file: { type: 'Musixmatch', syncTypes: 'Unsynced' },
    lines: [
      { text: 'one', lyricsAlignment: 'Unspecified' },
      { text: 'two', lyricsAlignment: 'Unspecified' },
    ],
  });
  assert.deepEqual(plain, { sync: 'plain', text: 'one\ntwo' });
  assert.equal(toSyncedLyrics({ lines: [] }), null);
});
