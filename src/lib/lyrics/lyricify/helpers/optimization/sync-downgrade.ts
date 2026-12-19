// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/SyncDowngrade.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: a line "is a FullLineInfo" when it has translations or a
// pronunciation; pronunciation dictionaries are not modelled.
import { type LineInfo } from '../../models/index.ts';

export function downgradeListToLineSynced(list: LineInfo[]): void {
  if (list == null || list.length === 0) return;
  for (let i = 0; i < list.length; i++) list[i] = downgradeToLineSynced(list[i]);
}

export function downgradeToLineSynced(line: LineInfo): LineInfo {
  if (line == null) return line;
  // 先递归处理 SubLine
  let sub = line.subLine;
  if (sub != null) sub = downgradeToLineSynced(sub);
  // 1) 已经是 LineInfo / FullLineInfo：只更新 SubLine
  if (line.syllables === undefined) {
    line.subLine = sub;
    return line;
  }
  // 2) 逐字/逐音节 => 降级为 LineInfo / FullLineInfo
  const syllables = line.syllables;
  if (syllables.length === 0) {
    line.subLine = sub;
    return line;
  }
  const downgraded: LineInfo = {
    text: line.text,
    startTime: syllables[0].startTime,
    endTime: syllables[syllables.length - 1].endTime,
    lyricsAlignment: line.lyricsAlignment,
    subLine: sub,
  };
  if (line.translations !== undefined || line.pronunciation !== undefined) {
    downgraded.translations = { ...(line.translations ?? {}) };
    if (line.pronunciation !== undefined) downgraded.pronunciation = line.pronunciation;
  }
  return downgraded;
}
