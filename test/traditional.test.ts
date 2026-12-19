import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converter, hasChineseTranslation, hasTranslation, loadConverter, withTraditionalTranslations } from '../src/lib/lyrics/traditional.ts';

type Line = { start: number; end: number; syllables: { text: string; start: number; end: number }[]; text?: string; translation?: string };
const line = (start: number, text: string, translation?: string): Line => ({ start, end: start + 1, syllables: [], text, translation });

test('traditional: words that one-character conversion gets wrong', async () => {
  const to = await loadConverter();
  assert.equal(converter(), to);
  assert.equal(to('头发 干净 皇后 干杯 尽管 理发 钟表'), '頭髮 乾淨 皇后 乾杯 儘管 理髮 鐘錶');
  // Taiwan forms and words.
  assert.equal(to('我们还在这里'), '我們還在這裡');
  assert.equal(to('看视频'), '看影片');
  // Already Traditional, or not Chinese: unchanged.
  assert.equal(to('仰望夜空'), '仰望夜空');
  assert.equal(to('Look at the stars'), 'Look at the stars');
});

test('traditional: only translations change, and results are reused', async () => {
  const to = await loadConverter();
  const lyrics = { lines: [line(1, '后来', '后来'), line(2, 'Look at the stars', '仰望天上的星星'), line(3, 'no translation')] };
  const out = withTraditionalTranslations(lyrics, to);
  const lines = out.lines as Line[];
  assert.equal(lines[0].text, '后来'); // the lyrics themselves are left as sent
  assert.equal(lines[0].translation, '後來');
  assert.equal(lines[1].translation, '仰望天上的星星');
  assert.equal(lines[2].translation, undefined);
  assert.equal(withTraditionalTranslations(lyrics, to), out);
});

test('traditional: which lyrics need the dictionary', () => {
  assert.equal(hasChineseTranslation(null), false);
  assert.equal(hasChineseTranslation({ lines: [line(1, 'a', 'We are still here')] }), false);
  assert.equal(hasChineseTranslation({ lines: [line(1, 'a'), line(2, 'b', '在这里')] }), true);
  assert.equal(hasChineseTranslation('<tt><body><p begin="1" end="2">우리</p></body></tt>'), false);
  assert.equal(hasChineseTranslation('<tt><head><translations><translation><text for="L1">我们</text></translation></translations></head></tt>'), true);
  assert.equal(hasChineseTranslation('[00:01.00]晴天'), false); // Chinese lyrics, but no translation
});

test('traditional: any translation counts for the sources panel', () => {
  assert.equal(hasTranslation(undefined), false);
  assert.equal(hasTranslation({ lines: [line(1, 'a'), line(2, 'b', ' ')] }), false);
  assert.equal(hasTranslation({ lines: [line(1, 'a', 'We are still here')] }), true);
  assert.equal(hasTranslation('<tt><body><p begin="1" end="2">우리</p></body></tt>'), false);
  assert.equal(hasTranslation('<tt><head><translations><translation xml:lang="en"><text for="L1">We</text></translation></translations></head></tt>'), true);
});
