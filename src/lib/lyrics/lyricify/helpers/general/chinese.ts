// TypeScript port of Lyricify Lyrics Helper Helpers/General/ChineseHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
//
// Changes:
// - `S2T`/`T2S` call Microsoft's TraditionalChineseToSimplifiedConverter in the
//   C#. There is no JavaScript version, so `s2t`/`t2s` use the single-character
//   tables of OpenCC (STCharacters/TSCharacters, first candidate) instead. They
//   are only used by `toSC(…, true)` / `toTC(…, true)` before the library's own
//   ChineseConverter tables, which are ported verbatim.
// - `StringInfo.ParseCombiningCharacters` is approximated by splitting into a
//   base code point plus its combining marks; as in the C#, only elements of
//   one UTF-16 code unit are looked up.
// - The `ref` overloads are omitted (strings are immutable in JS).
import { CHS_WORD, CHT_WORD, ST_KEYS, ST_VALUES, TS_KEYS, TS_VALUES } from './chinese-table.ts';

type CharMap = Map<string, string>;

/** `Dictionary.TryAdd` for every index: the first mapping of a character wins. */
function pairMap(keys: string, values: string): CharMap {
  const map: CharMap = new Map();
  for (let i = 0; i < keys.length; i++) if (!map.has(keys[i])) map.set(keys[i], values[i]);
  return map;
}

let chsToCht: CharMap | undefined;
let chtToChs: CharMap | undefined;
let tsMap: CharMap | undefined;
let stMap: CharMap | undefined;

/** `ChineseConverter.EnsureDictionary` */
function ensureDictionary() {
  if (!chsToCht || !chtToChs) {
    chsToCht = pairMap(CHS_WORD, CHT_WORD);
    chtToChs = pairMap(CHT_WORD, CHS_WORD);
  }
}

/** Text elements: a code point followed by any combining marks. */
const ELEMENT = /\P{M}\p{M}*|\p{M}+/gsu;

/** `ChineseConverter.ConvertByDictionary` */
function convertByDictionary(str: string | null | undefined, dict: CharMap): string {
  if (!str) return '';
  let out = '';
  for (const [el] of str.matchAll(ELEMENT)) out += el.length === 1 ? (dict.get(el) ?? el) : el;
  return out;
}

/** `ChineseConverter.ConvertToSimplifiedChinese` */
export function convertToSimplifiedChinese(str: string | null | undefined): string {
  ensureDictionary();
  return convertByDictionary(str, chtToChs!);
}

/** `ChineseConverter.ConvertToTraditionalChinese` */
export function convertToTraditionalChinese(str: string | null | undefined): string {
  ensureDictionary();
  return convertByDictionary(str, chsToCht!);
}

/** Simplified → Traditional (stand-in for Microsoft's converter, see header). */
export function s2t(text: string | null | undefined): string {
  if (text == null) return '';
  stMap ??= pairMap(ST_KEYS, ST_VALUES);
  return convertByDictionary(text, stMap);
}

/** Traditional → Simplified (stand-in for Microsoft's converter, see header). */
export function t2s(text: string | null | undefined): string {
  if (text == null) return '';
  tsMap ??= pairMap(TS_KEYS, TS_VALUES);
  return convertByDictionary(text, tsMap);
}

/** `ToTC` */
export function toTC(text: string | null | undefined, force = false): string {
  if (text == null) return '';
  if (force) text = s2t(text);
  return convertToTraditionalChinese(text);
}

/** `ToSC` */
export function toSC(text: string | null | undefined, force = false): string {
  if (text == null) return '';
  if (force) {
    text = t2s(text);
    text = text.replaceAll('藉', '借').replaceAll('咀', '嘴').replaceAll('昇', '升').replaceAll('髒', '脏');
  }
  return convertToSimplifiedChinese(text);
}
