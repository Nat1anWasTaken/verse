// TypeScript port of Lyricify Lyrics Helper Parsers/LrcParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: `Parse` and `ParseLyrics` share one state machine; a `full` flag
// selects the C#'s differences (attribute capture, `[offset:]` subtraction,
// the end-of-input check, timestamp-type reset). The pooled int array is a JS
// array with the same -1 sentinel handling. `List.Sort` (unstable in .NET) is
// JS's stable sort. Quirks kept on purpose: `[offset:]` is read digit by digit
// (a sign is not understood), and a line with nothing after its timestamps
// at the very end of the input is dropped.
import { compareLines, lineInfo, type LineInfo, type LyricsData, type TrackMetadata } from '../models/index.ts';
import { parseIntStrict } from './attributes.ts';

const S_NONE = 0;
const S_AWAITING_STATE = 1;
const S_AWAITING_STATE_LYRIC = 2;
const S_ATTRIBUTE = 3;
const S_ATTRIBUTE_CONTENT = 4;
const S_TIMESTAMP = 5;
const S_POSSIBLY_LYRIC = 6;
const S_LYRIC = 7;

const T_MINUTES = 0;
const T_SECONDS = 1;
const T_MILLISECONDS = 2;
const T_NONE = 3;

const digit = (c: string) => c.charCodeAt(0) - 48;
const isAsciiDigit = (c: string) => '0' <= c && c <= '9';

interface Run {
  lines: LineInfo[];
  attributes: [string, string][];
  trackMetadata: TrackMetadata;
}

function run(input: string, full: boolean): Run {
  const lines: LineInfo[] = [];
  let attributeName = '';
  const attributes: [string, string][] = [];
  const trackMetadata: TrackMetadata = {};
  let curStateStartPosition = 0;
  let timeCalculationCache = 0;
  let curTimestamps: number[] = Array.from({ length: 64 }, () => -1); // Max Count
  let curTimestamp = 0;
  let currentTimestampPosition = 0;
  let offset = 0;
  let reachesEnd = false;
  let lastCharacterIsLineBreak = false;
  let state = S_NONE;
  let timeStampType = T_NONE;

  const extend = () => {
    const next = Array.from({ length: curTimestamps.length * 2 }, () => -1);
    for (let k = 0; k < curTimestamps.length; k++) next[k] = curTimestamps[k];
    curTimestamps = next;
  };
  const emit = (text: string) => {
    for (let j = 0; j < curTimestamps.length; j++) {
      if (curTimestamps[j] === -1) break;
      lines.push(lineInfo(text.trim(), curTimestamps[j] - (full ? offset : 0)));
    }
  };

  for (let i = 0; i < input.length; i++) {
    const curChar = input[i];
    // 剥离开, 方便 分支预测
    if (state === S_LYRIC) {
      if (curChar !== '\n' && curChar !== '\r' && i + 1 < input.length) {
        continue;
      } else {
        if (i + 1 < input.length) {
          emit(input.substr(curStateStartPosition + 1, i - curStateStartPosition - 1));
          if (input[i + 1] === '\n' || input[i + 1] === '\r') i++;
          currentTimestampPosition = 0;
          state = S_NONE;
          continue;
        }
        if (i + 1 === input.length) {
          reachesEnd = true;
          if (curChar === '\r' || curChar === '\n') lastCharacterIsLineBreak = true;
        }
      }
    }
    if (reachesEnd && (!full || state === S_LYRIC)) {
      emit(input.substr(curStateStartPosition + 1, i - curStateStartPosition - (lastCharacterIsLineBreak ? 1 : 0)));
      continue;
    }
    switch (state) {
      case S_POSSIBLY_LYRIC:
        if (curChar === '[') state = S_AWAITING_STATE_LYRIC;
        else {
          i -= 1;
          state = S_LYRIC;
        }
        break;
      case S_NONE:
        curTimestamps.fill(-1);
        if (curChar === '[') state = S_AWAITING_STATE;
        break;
      case S_AWAITING_STATE:
        if (isAsciiDigit(curChar)) {
          // Time
          state = S_TIMESTAMP;
          timeStampType = T_MINUTES;
          curStateStartPosition = i;
          curTimestamp = 0;
          i--;
        } else {
          state = S_ATTRIBUTE;
          curStateStartPosition = i;
        }
        break;
      case S_AWAITING_STATE_LYRIC:
        if (isAsciiDigit(curChar)) {
          // Time
          state = S_TIMESTAMP;
          timeStampType = T_MINUTES;
          curStateStartPosition = i;
          curTimestamp = 0;
          i--;
        } else {
          state = S_LYRIC;
          curStateStartPosition = i - 2;
        }
        break;
      case S_ATTRIBUTE:
        if (curChar === ':') {
          if (full) {
            attributeName = input.slice(curStateStartPosition, i);
            curStateStartPosition = i + 1;
          }
          state = S_ATTRIBUTE_CONTENT;
        }
        break;
      case S_ATTRIBUTE_CONTENT:
        if (!full) {
          if (curChar === ']') state = S_NONE;
          break;
        }
        if (curChar === ']') {
          let attributeValue: string;
          if (attributeName === 'offset') {
            offset = timeCalculationCache;
            timeCalculationCache = 0;
            attributeValue = String(offset);
          } else {
            attributeValue = input.slice(curStateStartPosition, i);
          }
          // 将 Attribute 扔到 TrackMetadata 中
          switch (attributeName) {
            case 'ar':
              trackMetadata.artist = attributeValue;
              break;
            case 'al':
              trackMetadata.album = attributeValue;
              break;
            case 'ti':
              trackMetadata.title = attributeValue;
              break;
            case 'length': {
              const result = parseIntStrict(attributeValue);
              if (result !== null) trackMetadata.durationMs = result;
              break;
            }
          }
          attributes.push([attributeName, attributeValue]);
          attributeName = '';
          state = S_NONE;
          break;
        }
        if (attributeName === 'offset') {
          timeCalculationCache = timeCalculationCache * 10 + digit(curChar);
          continue;
        }
        break;
      case S_TIMESTAMP:
        if (timeStampType === T_MILLISECONDS) {
          if (curChar !== ']') {
            timeCalculationCache = timeCalculationCache * 10 + digit(curChar);
            continue;
          } else {
            const pow = i - curStateStartPosition - 1; // 几位小数
            curTimestamp += Math.trunc(timeCalculationCache * Math.trunc(10 ** (3 - pow)));
            if (currentTimestampPosition + 1 >= curTimestamps.length) extend();
            curTimestamps[currentTimestampPosition++] = curTimestamp;
            timeStampType = T_NONE;
            timeCalculationCache = 0;
            curStateStartPosition = i;
            curTimestamp = 0;
            state = S_POSSIBLY_LYRIC;
            continue;
          }
        }
        switch (curChar) {
          case ':':
          case '.':
            if (timeStampType === T_MINUTES) {
              curTimestamp = (curTimestamp + timeCalculationCache) * 60;
              timeCalculationCache = 0;
              timeStampType = T_SECONDS;
              continue;
            }
            if (timeStampType === T_SECONDS) {
              curTimestamp = (curTimestamp + timeCalculationCache) * 1000;
              curStateStartPosition = i;
              timeCalculationCache = 0;
              timeStampType = T_MILLISECONDS;
              continue;
            }
            throw new RangeError('unexpected separator in LRC timestamp');
          case ']':
            // 无毫秒数需要从此跳出
            if (currentTimestampPosition + 1 >= curTimestamps.length) extend();
            curTimestamps[currentTimestampPosition++] = (curTimestamp + timeCalculationCache) * 1000;
            timeCalculationCache = 0;
            curStateStartPosition = i;
            curTimestamp = 0;
            state = S_POSSIBLY_LYRIC;
            if (full) timeStampType = T_NONE;
            continue;
          default:
            timeCalculationCache = timeCalculationCache * 10 + digit(curChar);
            break;
        }
        break;
      default:
        throw new RangeError('invalid LRC parser state');
    }
  }
  lines.sort(compareLines);
  return { lines, attributes, trackMetadata };
}

export function parse(input: string): LyricsData {
  const { lines, attributes, trackMetadata } = run(input, true);
  void attributes; // collected but, as in the C#, not stored on the result
  return {
    trackMetadata,
    lines,
    file: { syncTypes: 'LineSynced', type: 'Lrc' },
  };
}

export function parseLyrics(input: string): LineInfo[] {
  return run(input, false).lines;
}
