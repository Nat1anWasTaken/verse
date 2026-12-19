// TypeScript port of Lyricify Lyrics Helper Helpers/Optimization/Yrc.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: none in behaviour (an empty syllable list throws, like `List.Last()`).
import { type LineInfo } from '../../models/index.ts';

export function standardizeYrcLyrics(lines: LineInfo[] | LineInfo): void {
  if (Array.isArray(lines)) {
    for (const line of lines) if (line.syllables !== undefined) standardizeYrcLyrics(line);
    return;
  }
  const list = lines.syllables!;
  const last = () => {
    if (!list.length) throw new Error('Sequence contains no elements');
    return list[list.length - 1];
  };
  // 移除最后的空格
  while (last().text === ' ') list.pop();
  for (let i = 0; i < list.length; i++) {
    // 移除空白格
    if (list[i].text.length === 0) {
      list.splice(i, 1);
      i--;
      continue;
    }
    // 合并单独的空格
    if (list[i].text === ' ') {
      if (i - 1 >= 0) list[i - 1].text += list[i].text;
      list.splice(i, 1);
      i--;
      continue;
    }
    // 合并标点符号
    const c = list[i].text[0];
    if (i > 0 && list[i].text.length <= 2 && (c === ',' || c === '.' || c === '?' || c === '!' || c === '"')) {
      if (i - 1 >= 0) list[i - 1].text += list[i].text;
      list.splice(i, 1);
      i--;
      continue;
    }
  }
}
