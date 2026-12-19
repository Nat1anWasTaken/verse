import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLyricDownloadResponse } from '../src/lib/lyrics/lyricify/decrypter/qrc-helper.ts';
import * as Qrc from '../src/lib/lyrics/lyricify/parsers/qrc.ts';
import * as Lrc from '../src/lib/lyrics/lyricify/parsers/lrc.ts';
import * as Krc from '../src/lib/lyrics/lyricify/parsers/krc.ts';
import { lineInfo, type LyricsData } from '../src/lib/lyrics/lyricify/models/index.ts';
import { toSyncedLyrics } from '../src/lib/lyrics/convert.ts';
import { TOLERANCE_MS, withTranslations } from '../src/lib/lyrics/translations.ts';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const data = (lines: [number, string][]): LyricsData => ({ lines: lines.map(([t, text]) => lineInfo(text, t)) });
const tr = (d: LyricsData) => d.lines!.map((l) => l.translations?.zh);

test('translations: QQ Music QRC and its LRC translation (end to end)', async () => {
  const r = await parseLyricDownloadResponse(fixture('qq-2156514-lyric-download.xml'));
  assert.ok(r);
  const merged = withTranslations(Qrc.parse(r.lyrics), r.trans);
  const stars = merged.lines!.find((l) => l.text.startsWith('Look at the stars'));
  assert.equal(stars?.translations?.zh, '仰望天上的星星');
  // Most lines of the song get one, and it reaches the converted lyrics.
  const translated = merged.lines!.filter((l) => l.translations?.zh).length;
  assert.ok(translated > merged.lines!.length / 2, `${translated} of ${merged.lines!.length}`);
  const out = toSyncedLyrics(merged)!;
  assert.equal(out.sync, 'word');
  const line = out.lyrics!.lines.find((l) =>
    l.syllables
      .map((s) => s.text)
      .join('')
      .startsWith('Look at the stars'),
  ) as { translation?: string };
  assert.equal(line.translation, '仰望天上的星星');
});

test('translations: matched by nearest start time, within the tolerance', () => {
  const d = data([
    [1000, 'one'],
    [4000, 'two'],
    [8000, 'three'],
  ]);
  // "two" is word-synced and starts 120 ms after its LRC stamp; nothing is near "three".
  assert.ok(TOLERANCE_MS < 1000);
  const merged = withTranslations(d, '[00:01.00]一\n[00:03.88]二\n[00:09.00]三');
  assert.deepEqual(tr(merged), ['一', '二', undefined]);
});

test('translations: one translation per line, given to the closest line', () => {
  const d = data([
    [1000, 'a'],
    [1300, 'b'],
  ]);
  assert.deepEqual(tr(withTranslations(d, '[00:01.25]乙')), [undefined, '乙']);
});

test('translations: a translation beaten to its nearest line still gets the next one in reach', () => {
  // 乙 is nearest to both lines; it takes the closer one (1350), and 甲 still reaches 1200.
  const d = data([
    [1200, 'a'],
    [1350, 'b'],
  ]);
  assert.deepEqual(tr(withTranslations(d, '[00:01.00]甲\n[00:01.30]乙')), ['甲', '乙']);
});

test('translations: placeholders, credits-only and malformed input change nothing', () => {
  const d = data([
    [1000, 'a'],
    [2000, 'b'],
  ]);
  assert.deepEqual(tr(withTranslations(d, '[00:01.00]//\n[00:02.00] ')), [undefined, undefined]);
  assert.equal(withTranslations(d, ''), d);
  assert.equal(withTranslations(d, null), d);
  assert.equal(withTranslations(d, 'not an lrc at all'), d);
});

test('translations: a "translation" identical to the line is not repeated', () => {
  const d = data([[1000, 'Hello World']]);
  assert.deepEqual(tr(withTranslations(d, '[00:01.00]hello world')), [undefined]);
});

test('translations: KRC translations reach the converted lyrics', () => {
  const out = toSyncedLyrics(Krc.parse(fixture('krc-yellow.krc')))!;
  const translations = out.lyrics!.lines.map((l) => (l as { translation?: string }).translation);
  assert.ok(translations.includes('仰望夜空'));
  // A blank KRC translation (" ") shows nothing.
  assert.equal(translations[0], undefined);
});

test('translations: plain LRC keeps working without a translation', () => {
  const lrc = Lrc.parse('[00:01.00]a\n[00:02.00]b');
  assert.equal(withTranslations(lrc, undefined), lrc);
  assert.equal(
    toSyncedLyrics(lrc)!.lyrics!.lines.every((l) => !('translation' in l)),
    true,
  );
});
