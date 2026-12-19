import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converter, hasChineseTranslation, hasTranslation, loadConverter, withConvertedTranslations } from '../src/lib/lyrics/chinese.ts';

type Line = { start: number; end: number; syllables: { text: string; start: number; end: number }[]; text?: string; translation?: string };
const line = (start: number, text: string, translation?: string): Line => ({ start, end: start + 1, syllables: [], text, translation });

test('chinese: to Traditional, words that one-character conversion gets wrong', async () => {
  const to = await loadConverter('hant');
  assert.equal(converter('hant'), to);
  assert.equal(to('头发 干净 皇后 干杯 尽管 理发 钟表'), '頭髮 乾淨 皇后 乾杯 儘管 理髮 鐘錶');
  // Taiwan forms and words.
  assert.equal(to('我们还在这里'), '我們還在這裡');
  assert.equal(to('看视频'), '看影片');
  // Already Traditional, or not Chinese: unchanged.
  assert.equal(to('仰望夜空'), '仰望夜空');
  assert.equal(to('Look at the stars'), 'Look at the stars');
});

test('chinese: to Simplified, with Mainland forms and words', async () => {
  const to = await loadConverter('hans');
  assert.equal(converter('hans'), to);
  assert.notEqual(converter('hant'), to);
  assert.equal(to('頭髮 乾淨 皇后 乾杯 儘管 理髮 鐘錶'), '头发 干净 皇后 干杯 尽管 理发 钟表');
  assert.equal(to('我們還在這裡'), '我们还在这里');
  assert.equal(to('著急 瞭解'), '着急 了解'); // Taiwan character forms
  assert.equal(to('軟體 網路'), '软件 网络');
  // Already Simplified, or not Chinese: unchanged.
  assert.equal(to('我们还在这里'), '我们还在这里');
  assert.equal(to('Look at the stars'), 'Look at the stars');
});

test('chinese: only translations change, and results are reused per script', async () => {
  const hant = await loadConverter('hant');
  const hans = await loadConverter('hans');
  const lyrics = {
    lines: [line(1, '后来', '后来'), line(2, 'Look at the stars', '仰望天上的星星'), line(3, 'no translation'), line(4, '後來', '後來')],
  };
  const out = withConvertedTranslations(lyrics, 'hant', hant);
  const lines = out.lines as Line[];
  assert.equal(lines[0].text, '后来'); // the lyrics themselves are left as sent
  assert.equal(lines[0].translation, '後來');
  assert.equal(lines[1].translation, '仰望天上的星星');
  assert.equal(lines[2].translation, undefined);
  assert.equal(withConvertedTranslations(lyrics, 'hant', hant), out);

  const simplified = withConvertedTranslations(lyrics, 'hans', hans);
  assert.notEqual(simplified, out);
  const s = simplified.lines as Line[];
  assert.equal(s[3].text, '後來');
  assert.equal(s[0].translation, '后来');
  assert.equal(s[3].translation, '后来');
  assert.equal(withConvertedTranslations(lyrics, 'hans', hans), simplified);
});

test('chinese: which lyrics need the dictionary', () => {
  assert.equal(hasChineseTranslation(null), false);
  assert.equal(hasChineseTranslation({ lines: [line(1, 'a', 'We are still here')] }), false);
  assert.equal(hasChineseTranslation({ lines: [line(1, 'a'), line(2, 'b', '在这里')] }), true);
  assert.equal(hasChineseTranslation('<tt><body><p begin="1" end="2">우리</p></body></tt>'), false);
  assert.equal(
    hasChineseTranslation('<tt><head><translations><translation><text for="L1">我们</text></translation></translations></head></tt>'),
    true,
  );
  assert.equal(hasChineseTranslation('[00:01.00]晴天'), false); // Chinese lyrics, but no translation
});

test('chinese: any translation counts for the sources panel', () => {
  assert.equal(hasTranslation(undefined), false);
  assert.equal(hasTranslation({ lines: [line(1, 'a'), line(2, 'b', ' ')] }), false);
  assert.equal(hasTranslation({ lines: [line(1, 'a', 'We are still here')] }), true);
  assert.equal(hasTranslation('<tt><body><p begin="1" end="2">우리</p></body></tt>'), false);
  assert.equal(
    hasTranslation('<tt><head><translations><translation xml:lang="en"><text for="L1">We</text></translation></translations></head></tt>'),
    true,
  );
});
