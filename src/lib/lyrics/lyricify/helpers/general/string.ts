// TypeScript port of Lyricify Lyrics Helper Helpers/General/StringHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: extension methods are plain functions; `Contains(this string, List<string>)`
// is `containsAny`. The 31 KB emoji alternation regex is replaced by the Unicode
// `Extended_Pictographic` / `Regional_Indicator` properties, and emoji checks take a
// code point (a C# `char` can't hold most emoji). `\p{IsCJKUnifiedIdeographs}` is the
// U+4E00–U+9FFF block, as in .NET. `getMillisecondsFromString` mimics `int.Parse`
// (whole string must be an integer, else null).
import { toSC } from './chinese.ts';

// #region Comparison

export function isSame(str1: string | null | undefined, str2: string | null | undefined): boolean {
  if (str1 === str2) return true;
  return !str1 && !str2;
}

const isNullOrWhiteSpace = (s: string | null | undefined) => s == null || s.trim() === '';

export function isSameWhiteSpace(str1: string | null | undefined, str2: string | null | undefined): boolean {
  if (str1 === str2) return true;
  return isNullOrWhiteSpace(str1) && isNullOrWhiteSpace(str2);
}

export function isSameTrim(str1: string | null | undefined, str2: string | null | undefined): boolean {
  const a = (str1 ?? '').trim();
  const b = (str2 ?? '').trim();
  return a === b;
}

/** Longest common subsequence over the longer length, as a percentage rounded to 2 places. */
export function computeTextSame(textX: string, textY: string, isCase = false): number {
  if (textX.length <= 0 || textY.length <= 0) return 0;
  if (!isCase) {
    textX = textX.toLowerCase();
    textY = textY.toLowerCase();
  }
  const n = Math.max(textX.length, textY.length) + 1;
  const dp: Int32Array[] = Array.from({ length: n }, () => new Int32Array(n));
  for (let x = 0; x < textX.length; x++) {
    for (let y = 0; y < textY.length; y++) {
      if (textX[x] === textY[y]) dp[x + 1][y + 1] = dp[x][y] + 1;
      else dp[x + 1][y + 1] = Math.max(dp[x][y + 1], dp[x + 1][y]);
    }
  }
  return roundHalfEven((dp[textX.length][textY.length] / Math.max(textX.length, textY.length)) * 100, 2);
}

/** .NET `Math.Round(x, digits)` rounds half to even. */
function roundHalfEven(x: number, digits: number): number {
  const f = 10 ** digits;
  const v = x * f;
  const r = Math.round(v);
  const isHalf = Math.abs(v - Math.trunc(v)) === 0.5;
  return (isHalf && r % 2 !== 0 ? r - 1 : r) / f;
}

// #endregion

// #region Conversion & Process

export function removeDuoSpaces(str: string): string {
  while (str.includes('  ')) str = str.replaceAll('  ', ' ');
  return str;
}

export function removeTripleSpaces(str: string): string {
  while (str.includes('   ')) str = str.replaceAll('   ', '  ');
  return str;
}

export function fixCommaAfterSpace(str: string): string {
  return removeDuoSpaces(str.replaceAll(',', ', '));
}

export function removeDuoBackslashN(str: string): string;
export function removeDuoBackslashN(str: string | null | undefined): string | null | undefined;
export function removeDuoBackslashN(str: string | null | undefined) {
  if (str == null) return str;
  while (str.includes('\n\n')) str = str.replaceAll('\n\n', '\n');
  return str;
}

export function removeBackslashR(str: string): string;
export function removeBackslashR(str: string | null | undefined): string | null | undefined;
export function removeBackslashR(str: string | null | undefined) {
  if (str == null) return str;
  return str.replaceAll('\r', '');
}

const pad = (n: number, w: number) => String(n).padStart(w, '0');

export function formatTimeMsToTimestampString(time: number, millisecond = true): string {
  if (time < 0) return '0:00';
  let minute = 0;
  let second = Math.trunc(Math.trunc(time) / 1000);
  if (second >= 60) {
    minute = Math.trunc(second / 60);
    second %= 60;
  }
  return millisecond ? `${pad(minute, 2)}:${pad(second, 2)}.${pad(Math.trunc(time) % 1000, 3)}` : `${pad(minute, 1)}:${pad(second, 2)}`;
}

/** `int.Parse`: optional sign and surrounding whitespace, digits only; throws otherwise. */
function intParse(s: string): number {
  const t = s.trim();
  if (!/^[+-]?\d+$/.test(t)) throw new Error(`not an integer: ${s}`);
  return parseInt(t, 10);
}

export function getMillisecondsFromString(time: string): number | null {
  try {
    if (!time.includes(':')) {
      if (time.includes('.')) {
        const times = time.split('.');
        if (times.length === 2) return intParse(times[0]) * 1000 + intParse(times[1]);
      } else {
        return intParse(time);
      }
    } else {
      let timeTotal = 0;
      const times = time.split(':');
      if (times.length === 2) {
        if (times[1].includes('.')) {
          const t = times[1].split('.');
          if (t.length === 2) timeTotal += intParse(t[0]) * 1000 + intParse(t[1]);
        }
        timeTotal += intParse(times[0]) * 1000 * 60;
      } else if (times.length === 3) {
        if (times[2].includes('.')) {
          const t = times[2].split('.');
          if (t.length === 2) timeTotal += intParse(t[0]) * 1000 + intParse(t[1]);
        }
        timeTotal += intParse(times[1]) * 1000 * 60;
        timeTotal += intParse(times[0]) * 1000 * 60 * 60;
      }
      return timeTotal;
    }
  } catch {
    // fall through
  }
  return null;
}

export function toUpperFirst(str: string, start = 0): string {
  if (str == null) return str;
  if (start >= str.length) return str;
  return str.slice(0, start) + str[start].toUpperCase() + str.slice(start + 1);
}

/** Text after `start` up to `end` (or to the end of the string); null when `start` is absent. */
export function between(str: string, start: string, end: string): string | null {
  const i = str.indexOf(start);
  if (i === -1) return null;
  str = str.slice(i + start.length);
  const e = str.indexOf(end);
  if (e !== -1) str = str.slice(0, e);
  return str;
}

/** Reverses UTF-16 code units, as `char[]` reversal does. */
export function reverse(str: string): string {
  if (str == null) return str;
  return str.split('').reverse().join('');
}

export function remove(str: string, substring: string): string {
  if (str == null) return str;
  return str.replaceAll(substring, '');
}

/** `char.IsControl`: U+0000–U+001F and U+007F–U+009F. */
const isControl = (c: string) => {
  const n = c.charCodeAt(0);
  return n <= 0x1f || (n >= 0x7f && n <= 0x9f);
};

export function removeControlChars(value: string, ...excludeChars: string[]): string {
  if (value == null) throw new TypeError('value');
  return value
    .split('')
    .filter((c) => !isControl(c) || excludeChars.includes(c))
    .join('');
}

export function fixIWords(str: string): string {
  return str
    .replaceAll(' i ', ' I ')
    .replaceAll("i'd ", "I'd ")
    .replaceAll("i'm", "I'm")
    .replaceAll("i'll", "I'll")
    .replaceAll("i've", "I've");
}

export function removeFrontBackBrackets(str: string): string {
  if (str == null) return str;
  str = str.trim();
  if (str[0] === '(' || str[0] === '（') str = str.slice(1);
  if (str[str.length - 1] === ')' || str[str.length - 1] === '）') str = str.slice(0, -1);
  return str.trim();
}

// #endregion

// #region Determine

export function canStartNewLine(str: string): boolean {
  return str.endsWith(' ') || str.endsWith(',') || str.endsWith('/');
}

export function containsAny(str: string, list: string[]): boolean {
  for (const item of list) if (str.includes(item)) return true;
  return false;
}

/** .NET `\d` matches any Unicode decimal digit. */
export function isNumber(str: string): boolean {
  return /^\p{Nd}+$/u.test(str);
}

// #endregion

// #region CJK

const SYMBOL = /[`~!@#$%^&*()+=|{}':;',\[\].<>/?~！@#￥%……&*（）——+|{}《》【】‘；：”“’。，、？"]/g;
const SYMBOL_ONE = new RegExp(SYMBOL.source);
const CJK_BLOCK = /[\u4e00-\u9fff]/;

export function hasCJK(str: string, includeColon = false): boolean {
  if (includeColon && str.includes('：')) return true;
  str = str.replace(SYMBOL, '');
  return /[\u4e00-\u9fff]|^[\u0800-\u4e00]|^[\u4e00-\u9fa5]|^[\uac00-\ud7ff]/.test(str);
}

export function isCJK(str: string, includeColon = false): boolean {
  if (includeColon && str === '：') return true;
  return CJK_BLOCK.test(str);
}

export function optimizeCJK(str: string): string {
  let text = '';
  let isCJKPrev = false;
  let isSymbolPrev = false;
  for (const ch of str.split('')) {
    const isSymbol = SYMBOL_ONE.test(ch);
    const cjk = CJK_BLOCK.test(ch);
    // Use spaces to separate non-CJK words.
    if (cjk !== isCJKPrev && !isSymbol && !isSymbolPrev) text += ' ';
    text += ch;
    isCJKPrev = cjk;
    isSymbolPrev = isSymbol;
  }
  return text.replaceAll('  ', ' ').trim();
}

// #endregion

// #region Chinese

export function isChinese(ch: string): boolean {
  return ch >= '\u4e00' && ch <= '\u9fff';
}

export function hasChinese(str: string | null | undefined): boolean {
  if (str == null) return false;
  return /[\u4e00-\u9fff]/.test(str);
}

export function chinesePercentage(text: string): number {
  let count = 0;
  let spareCount = 0;
  for (let i = 0; i < text.length; i++) {
    if (isChinese(text[i])) count++;
    else if (text[i] === '\n' || text[i] === '\r' || text[i] === '\t') spareCount++;
  }
  return text.length - spareCount > 0 ? count / (text.length - spareCount) : 0;
}

export function traditionalChineseConfidence(text: string): number {
  let n = 0;
  let total = 0;
  const sc = toSC(text);
  for (let i = 0; i < text.length; i++) {
    if (isChinese(text[i])) {
      total++;
      if (text[i] !== sc[i]) n++;
    }
  }
  return n / total;
}

// #endregion

// #region Emoji

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/** `character` is a one-character string (any code point) or a code point number. */
export function isEmoji(character: string | number, full = true): boolean {
  const cp = typeof character === 'number' ? character : (character.codePointAt(0) ?? 0);
  if (full) return EMOJI.test(String.fromCodePoint(cp));
  return (
    (cp >= 0x1f600 && cp <= 0x1f64f) || // Emoticons
    (cp >= 0x1f300 && cp <= 0x1f5ff) || // Misc Symbols and Pictographs
    (cp >= 0x1f680 && cp <= 0x1f6ff) || // Transport and Map Symbols
    (cp >= 0x2600 && cp <= 0x26ff) || // Misc Symbols
    (cp >= 0x2700 && cp <= 0x27bf) || // Dingbats
    cp === 0x2b50 || // Star emoji
    cp === 0x2b55 // Another star emoji
  );
}

export function containsEmoji(str: string | null | undefined, _full = true): boolean {
  if (!str) return false;
  return EMOJI.test(str);
}

// #endregion
