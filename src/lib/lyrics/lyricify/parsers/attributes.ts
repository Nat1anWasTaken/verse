// TypeScript port of Lyricify Lyrics Helper Parsers/AttributesHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: the string overload returns `{ offset, index }` instead of using an
// out parameter. "Is the additional info a KrcAdditionalInfo" is `file.type === 'Krc'`.
import type { LyricsData } from '../models/index.ts';
import { between } from '../helpers/general/string.ts';

/** `int.TryParse` / `int.Parse`: optional sign, digits, surrounding whitespace. */
export function parseIntStrict(s: string | null | undefined): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (!/^[+-]?\d+$/.test(t)) return null;
  const n = parseInt(t, 10);
  return n > 2147483647 || n < -2147483648 ? null : n;
}

function apply(data: LyricsData, key: string, value: string, offset: number | null): number | null {
  data.trackMetadata ??= {};
  switch (key) {
    case 'ar':
      data.trackMetadata.artist = value;
      break;
    case 'al':
      data.trackMetadata.album = value;
      break;
    case 'ti':
      data.trackMetadata.title = value;
      break;
    case 'length': {
      const result = parseIntStrict(value);
      if (result !== null) data.trackMetadata.durationMs = result;
      break;
    }
    case 'offset': {
      const result = parseIntStrict(value);
      if (result !== null) offset = result;
      break;
    }
  }
  return offset;
}

function attributesList(data: LyricsData): [string, string][] {
  data.file!.additionalInfo ??= {};
  return (data.file!.additionalInfo.attributes ??= []);
}

/** Reads leading `[key:value]` lines of a whole string; `index` is where they end. */
export function parseGeneralAttributesToLyricsDataFromString(data: LyricsData, input: string): { offset: number | null; index: number } {
  let offset: number | null = null;
  data.trackMetadata ??= {};
  let index = 0;
  for (; index < input.length; index++) {
    if (input[index] === '[') {
      const endIndex = input.indexOf('\n', index);
      if (endIndex === -1) throw new RangeError('attribute line without a line break'); // C# range with -1 throws
      const infoLine = input.slice(index, endIndex);
      if (isAttributeLine(infoLine)) {
        const [key, value] = getAttribute(infoLine);
        offset = apply(data, key, value, offset);
        attributesList(data).push([key, value]);
        index = endIndex;
      } else break;
    } else break;
  }
  return { offset, index };
}

/** Reads and removes the leading attribute lines of `lines`. */
export function parseGeneralAttributesToLyricsData(data: LyricsData, lines: string[]): number | null {
  let offset: number | null = null;
  data.trackMetadata ??= {};
  for (let i = 0; i < lines.length; i++) {
    if (isAttributeLine(lines[i])) {
      const [key, value] = getAttribute(lines[i]);
      offset = apply(data, key, value, offset);
      if (key === 'hash' && data.file?.type === 'Krc') data.file.additionalInfo!.hash = value;
      else attributesList(data).push([key, value]);
      lines.splice(i--, 1);
    } else break;
  }
  return offset;
}

export function isAttributeLine(line: string): boolean {
  line = line.trim(); // 防止 \r 干扰
  return line.startsWith('[') && line.endsWith(']') && line.includes(':');
}

function getAttribute(line: string): [string, string] {
  line = line.trim(); // 防止 \r 干扰
  const key = between(line, '[', ':')!;
  const value = line.slice(line.indexOf(':') + 1, -1);
  return [key, value];
}
