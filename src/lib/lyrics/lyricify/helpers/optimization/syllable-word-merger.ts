// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/SyllableWordMerger.cs
// and the FullSyllableInfo model from Models/SyllableInfo.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: FullSyllableInfo (a word made of several timed syllables) is a
// SyllableInfo with `subItems`, so it fits in `LineInfo.syllables`; its text
// and times are kept equal to its parts by `refreshGroup`. Pronunciation data
// is not modelled, so `HasSharedPronunciation` is always false.
import { refreshLine, type LineInfo, type SyllableInfo } from '../../models/index.ts';

export interface FullSyllableInfo extends SyllableInfo {
  subItems: SyllableInfo[];
}

export const isFullSyllable = (s: SyllableInfo): s is FullSyllableInfo => Array.isArray((s as FullSyllableInfo).subItems);

export function fullSyllable(subItems: SyllableInfo[]): FullSyllableInfo {
  return refreshGroup({ text: '', startTime: 0, endTime: 0, subItems });
}

/** `FullSyllableInfo.RefreshProperties` */
export function refreshGroup(s: FullSyllableInfo): FullSyllableInfo {
  s.text = s.subItems.map((x) => x.text).join('');
  s.startTime = s.subItems[0].startTime;
  s.endTime = s.subItems[s.subItems.length - 1].endTime;
  return s;
}

export function merge(line: LineInfo): void {
  const syllables = line.syllables ?? [];
  if (syllables.length < 2) return;
  const merged: SyllableInfo[] = [];
  for (const current of syllables) {
    if (merged.length > 0 && shouldMerge(merged[merged.length - 1].text, current.text)) {
      merged[merged.length - 1] = mergeItems(merged[merged.length - 1], current);
    } else {
      merged.push(current);
    }
  }
  line.syllables = merged;
  refreshLine(line);
}

export function isChineseOrJapaneseCharacter(character: string): boolean {
  return (
    (character >= '\u4E00' && character <= '\u9FFF') ||
    (character >= '\u3400' && character <= '\u4DBF') ||
    (character >= '\u3040' && character <= '\u309F') ||
    (character >= '\u30A0' && character <= '\u30FF') ||
    (character >= '\u31F0' && character <= '\u31FF')
  );
}

const isWhiteSpace = (c: string) => /\s/.test(c) && c !== '\uFEFF';
const isLetterOrDigit = (c: string) => /[\p{L}\p{Nd}]/u.test(c);
const chars = (s: string) => s.split('');

function shouldMerge(previousText: string | undefined, currentText: string | undefined): boolean {
  if (!previousText || !currentText) return false;
  if (isWhiteSpace(previousText[previousText.length - 1]) || isWhiteSpace(currentText[0])) return false;
  if (chars(previousText).some(isChineseOrJapaneseCharacter) || chars(currentText).some(isChineseOrJapaneseCharacter)) return false;
  return chars(previousText).some(isLetterOrDigit) && chars(currentText).some(isLetterOrDigit);
}

function mergeItems(previous: SyllableInfo, current: SyllableInfo): SyllableInfo {
  const currentItems = flatten(current);
  if (isFullSyllable(previous)) {
    previous.subItems.push(...currentItems);
    return refreshGroup(previous);
  }
  const items = flatten(previous);
  items.push(...currentItems);
  return fullSyllable(items);
}

function flatten(item: SyllableInfo): SyllableInfo[] {
  if (isFullSyllable(item)) return item.subItems.map((p) => ({ text: p.text, startTime: p.startTime, endTime: p.endTime }));
  return [{ text: item.text, startTime: item.startTime, endTime: item.endTime }];
}
