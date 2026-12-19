// TypeScript port of Lyricify Lyrics Helper Parsers/YrcParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: Newtonsoft deserialization is JSON.parse (a JSON `null` line gives
// no credits, as DeserializeObject returns null). `char.IsNumber` is `\p{N}`.
// A leading credit line without a line break after it throws, as the C# range does.
import { lineInfo, syllableLine, type LineInfo, type LyricsData, type SyllableInfo } from '../models/index.ts';
import type { CreditsInfo } from './models/yrc.ts';

const isNumber = (c: string | undefined) => c !== undefined && /\p{N}/u.test(c);
const digit = (c: string) => c.charCodeAt(0) - 48;

function credits(json: string): CreditsInfo | null {
  return JSON.parse(json) as CreditsInfo | null;
}

function creditLine(c: CreditsInfo): LineInfo {
  return lineInfo(c.c.map((x) => x.tx).join(''), c.t);
}

function writersOf(c: CreditsInfo): string[] | undefined {
  if (c.c.length > 0 && c.c[0].tx.startsWith('作词'))
    return c.c
      .slice(1)
      .map((x) => x.tx)
      .filter((t) => t !== '/');
  return undefined;
}

export function parse(input: string): LyricsData {
  const lyricsData: LyricsData = { file: { type: 'Yrc', syncTypes: 'SyllableSynced' } };
  const lines: LineInfo[] = [];
  // 处理信息行
  let i = 0;
  for (; i < input.length; i++) {
    if (input[i] === '{') {
      const endIndex = input.indexOf('\n', i);
      if (endIndex === -1) throw new RangeError('YRC credit line without a line break');
      const c = credits(input.slice(i, endIndex));
      if (c != null) {
        lines.push(creditLine(c));
        lyricsData.file!.syncTypes = 'MixedSynced'; // 有信息行，说明是混合同步
        const w = writersOf(c);
        if (w) lyricsData.writers = w;
      }
      i = endIndex;
    } else if (input[i] === '\n' || input[i] === '\r') {
      continue;
    } else {
      break;
    }
  }
  let j = input.length - 1;
  while (j >= 0 && (input[j] === '\n' || input[j] === '\r')) j--;
  const endCredits: LineInfo[] = [];
  for (; j >= 0; j--) {
    if (input[j] === '}') {
      let startIndex = input.lastIndexOf('\n', j);
      if (startIndex === -1) startIndex = 0;
      else startIndex++;
      const c = credits(input.slice(startIndex, j + 1));
      if (c != null) {
        endCredits.push(creditLine(c));
        lyricsData.file!.syncTypes = 'MixedSynced'; // 有信息行，说明是混合同步
        const w = writersOf(c);
        if (w) lyricsData.writers = w;
      }
      j = startIndex - 1;
    } else if (input[j] === '\n' || input[j] === '\r') {
      continue;
    } else {
      break;
    }
  }
  // 处理歌词行
  if (j + 1 - i < 0) throw new RangeError('YRC: credit lines overlap');
  lines.push(...parseOnlyLyrics(input.slice(i, j + 1)));
  endCredits.reverse();
  lines.push(...endCredits);
  lyricsData.lines = lines;
  return lyricsData;
}

export function parseLyrics(input: string): LineInfo[] {
  const lines: LineInfo[] = [];
  // 处理信息行
  let i = 0;
  for (; i < input.length; i++) {
    if (input[i] === '{') {
      let endIndex = input.indexOf('\n', i);
      if (endIndex === -1) endIndex = input.length;
      const c = credits(input.slice(i, endIndex));
      if (c != null) lines.push(creditLine(c));
      i = endIndex;
    } else if (input[i] === '\n' || input[i] === '\r') {
      continue;
    } else {
      break;
    }
  }
  let j = input.length - 1;
  while (j >= 0 && (input[j] === '\n' || input[j] === '\r')) j--;
  for (; j >= 0; j--) {
    if (input[j] === '}') {
      // 按照原始逻辑，不解析末尾的信息行，只用于定位
      let startIndex = input.lastIndexOf('\n', j);
      if (startIndex === -1) startIndex = 0;
      else startIndex++;
      j = startIndex - 1;
    } else if (input[j] === '\n' || input[j] === '\r') {
      continue;
    } else {
      break;
    }
  }
  if (j < i) j = i - 1;
  // 处理歌词行
  lines.push(...parseOnlyLyrics(input.slice(i, j + 1)));
  return lines;
}

const S_NONE = 0;
const S_LYRIC_TIMESTAMP = 1;
const S_WORD_TIMESTAMP = 2;
const S_LYRIC_DURATION = 3;
const S_WORD_DURATION = 4;
const S_WORD_UNKNOWN_ITEM = 5;
const S_POSSIBLY_LYRIC_DURATION = 6;
const S_POSSIBLY_WORD_DURATION = 7;
const S_POSSIBLY_LYRIC_TIMESTAMP = 8;
const S_POSSIBLY_WORD_TIMESTAMP = 9;
const S_LYRIC = 10;

export function parseOnlyLyrics(input: string): LineInfo[] {
  const lines: LineInfo[] = [];
  let karaokeWordInfos: SyllableInfo[] = [];
  let timeSpanBuilder = 0;
  let lyricStringBuilder = '';
  let wordTimespan = 0;
  let wordDuration = 0;
  let state = S_NONE;
  let reachesEnd = false;
  const flushLine = () => {
    karaokeWordInfos.push({ text: lyricStringBuilder, startTime: wordTimespan, endTime: wordTimespan + wordDuration });
    lines.push(syllableLine(karaokeWordInfos));
    karaokeWordInfos = [];
    lyricStringBuilder = '';
  };
  for (let i = 0; i < input.length; i++) {
    const curChar = input[i];
    if (curChar === '\n' || curChar === '\r' || i + 1 === input.length) {
      if (i + 1 < input.length) {
        if (input[i + 1] === '\n' || input[i + 1] === '\r') i++;
        flushLine();
        state = S_NONE;
        continue;
      }
      if (i + 1 === input.length) reachesEnd = true;
    }
    let handled = false; // a `continue` from the first switch
    switch (curChar) {
      case '[':
        if (state === S_LYRIC && i + 1 < input.length && !isNumber(input[i + 1])) break;
        state = S_POSSIBLY_LYRIC_TIMESTAMP;
        handled = true;
        break;
      case ',':
        if (state === S_LYRIC && i + 1 < input.length && !isNumber(input[i + 1])) break;
        if (state === S_LYRIC_TIMESTAMP) {
          state = S_POSSIBLY_LYRIC_DURATION;
          timeSpanBuilder = 0;
        } else if (state === S_WORD_TIMESTAMP) {
          state = S_POSSIBLY_WORD_DURATION;
          wordTimespan = timeSpanBuilder;
          timeSpanBuilder = 0;
        } else {
          state = S_WORD_UNKNOWN_ITEM;
          wordDuration = timeSpanBuilder;
          timeSpanBuilder = 0;
        }
        handled = true;
        break;
      case ']':
        if (state === S_LYRIC && i + 1 < input.length && !isNumber(input[i + 1])) break;
        state = S_NONE;
        timeSpanBuilder = 0;
        handled = true;
        break;
      case '(':
        if (state === S_LYRIC) {
          if (i + 1 < input.length && !isNumber(input[i + 1])) break;
          karaokeWordInfos.push({ text: lyricStringBuilder, startTime: wordTimespan, endTime: wordTimespan + wordDuration });
          lyricStringBuilder = '';
        }
        state = S_POSSIBLY_WORD_TIMESTAMP;
        handled = true;
        break;
      case ')':
        if (state === S_LYRIC && i + 1 < input.length && !isNumber(input[i + 1])) break;
        state = S_LYRIC;
        handled = true;
        break;
    }
    if (handled) continue;
    switch (state) {
      case S_POSSIBLY_LYRIC_TIMESTAMP:
        if (isNumber(curChar)) state = S_LYRIC_TIMESTAMP;
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_LYRIC_TIMESTAMP:
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_POSSIBLY_WORD_TIMESTAMP:
        if (isNumber(curChar)) state = S_WORD_TIMESTAMP;
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_WORD_TIMESTAMP:
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_POSSIBLY_LYRIC_DURATION:
        if (isNumber(curChar)) state = S_LYRIC_DURATION;
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_LYRIC_DURATION:
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_POSSIBLY_WORD_DURATION:
        if (isNumber(curChar)) state = S_WORD_DURATION;
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_WORD_DURATION:
        timeSpanBuilder = timeSpanBuilder * 10 + digit(curChar);
        break;
      case S_LYRIC:
        if (reachesEnd && (input[i] === '\n' || input[i] === '\r')) break;
        lyricStringBuilder += curChar;
        break;
    }
    if (reachesEnd) flushLine();
  }
  return lines;
}
