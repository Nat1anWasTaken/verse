// Bridge from the ported Lyricify model (LyricsData, milliseconds) to the
// `synced-lyrics` model that <am-lyrics> renders (seconds). Not a port.
//
// synced-lyrics' word rule: whitespace at the end of a syllable ends a word,
// syllables with nothing between them form one word. Sources put spaces in
// all sorts of places (own syllables, leading, trailing), so every space is
// moved onto the end of the syllable before it.
import type { LyricLine, LyricSyllable, Lyrics } from 'synced-lyrics';
import type { LineInfo, LyricsData, SyllableInfo } from './lyricify/models/index.ts';
import { isFullSyllable } from './lyricify/helpers/optimization/syllable-word-merger.ts';

/**
 * `synced-lyrics` shows `translation` under a line from 2.2 on; older
 * versions ignore it. Typed here so this builds against either.
 */
type TranslatedLine = LyricLine & { translation?: string };

export interface Converted {
  sync: 'word' | 'line' | 'plain';
  lyrics?: Lyrics;
  text?: string;
}

const seconds = (ms: number) => Math.round(ms) / 1000;
const MAX_LINE_MS = 10_000;
const LAST_LINE_MS = 5_000;

/** Flatten merged word groups back into their timed parts. */
function leaves(syllables: SyllableInfo[]): SyllableInfo[] {
  return syllables.flatMap((s) => (isFullSyllable(s) ? s.subItems : [s]));
}

export function toSyllables(raw: SyllableInfo[]): LyricSyllable[] {
  const out: LyricSyllable[] = [];
  const endWord = () => {
    const prev = out[out.length - 1];
    if (prev && !/\s$/.test(prev.text)) prev.text += ' ';
  };
  for (const s of leaves(raw)) {
    if (!Number.isFinite(s.startTime) || !Number.isFinite(s.endTime)) continue;
    const text = s.text ?? '';
    const lead = /^\s/.test(text);
    const body = text.trim();
    if (lead) endWord();
    if (!body) {
      // A whitespace-only syllable is a word boundary; an empty one is nothing.
      if (text.length) endWord();
      continue;
    }
    const trail = /\s$/.test(text);
    out.push({ text: trail ? body + ' ' : body, start: seconds(s.startTime), end: seconds(Math.max(s.endTime, s.startTime)) });
  }
  if (out.length) out[out.length - 1].text = out[out.length - 1].text.trimEnd();
  return out;
}

/** When a line starts (ms): its own start time, or its first timed syllable's. */
export const lineStart = (l: LineInfo): number | undefined => {
  if (l.startTime != null && Number.isFinite(l.startTime)) return l.startTime;
  const first = l.syllables && leaves(l.syllables)[0];
  return first && Number.isFinite(first.startTime) ? first.startTime : undefined;
};

const lineEnd = (l: LineInfo): number | undefined => {
  const ls = l.syllables ? leaves(l.syllables) : [];
  const last = ls[ls.length - 1]?.endTime;
  const candidates = [l.endTime, last].filter((x): x is number => x != null && Number.isFinite(x));
  return candidates.length ? Math.max(...candidates) : undefined;
};

/** Outer brackets around background vocals ("(oh)") are dropped: they're shown as background already. */
function stripBrackets(syllables: LyricSyllable[]): LyricSyllable[] {
  if (!syllables.length) return syllables;
  const first = syllables[0];
  const last = syllables[syllables.length - 1];
  if (/^[(（]/.test(first.text) && /[)）]\s*$/.test(last.text)) {
    first.text = first.text.slice(1);
    last.text = last.text.replace(/[)）](\s*)$/, '$1');
  }
  return syllables;
}

function background(sub: LineInfo, start: number, end: number): LyricSyllable[] | undefined {
  let syllables: LyricSyllable[];
  if (sub.syllables?.length) syllables = toSyllables(sub.syllables);
  else {
    const text = sub.text?.trim();
    if (!text) return undefined;
    const s = sub.startTime ?? start;
    const e = sub.endTime ?? end;
    syllables = [{ text, start: seconds(s), end: seconds(Math.max(e, s)) }];
  }
  syllables = stripBrackets(syllables).filter((s) => s.text.trim());
  return syllables.length ? syllables : undefined;
}

/**
 * The translation to show under a line: Chinese first (the language the
 * Chinese services translate into), then whichever language the line has.
 */
function translationOf(l: LineInfo): string | undefined {
  const t = l.translations;
  if (!t) return undefined;
  const text = (t.zh ?? Object.values(t).find((v) => v?.trim()))?.trim();
  return text || undefined;
}

const textOf = (l: LineInfo) => (l.syllables?.length ? leaves(l.syllables).map((s) => s.text).join('') : (l.text ?? '')).trim();

/** Lyricify LyricsData → synced-lyrics Lyrics (or plain text when nothing is timed). Null when there's nothing to show. */
export function toSyncedLyrics(data: LyricsData): Converted | null {
  const lines = data.lines ?? [];
  const timed = data.file?.syncTypes !== 'Unsynced' && lines.some((l) => lineStart(l) !== undefined);
  if (!timed) {
    const text = lines
      .map((l) => textOf(l))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return text ? { sync: 'plain', text } : null;
  }

  const usable = lines
    .map((line, index) => ({ line, index, start: lineStart(line) }))
    .filter((x): x is { line: LineInfo; index: number; start: number } => x.start !== undefined && textOf(x.line) !== '')
    .sort((a, b) => a.start - b.start || a.index - b.index);

  const out: LyricLine[] = [];
  usable.forEach(({ line, start }, i) => {
    const next = usable[i + 1]?.start;
    const syllables = line.syllables?.length ? toSyllables(line.syllables) : [];
    let end = lineEnd(line);
    if (end === undefined || end <= start) end = next !== undefined ? Math.min(Math.max(next, start), start + MAX_LINE_MS) : start + LAST_LINE_MS;
    const l: TranslatedLine = { start: seconds(start), end: seconds(end), syllables };
    if (!syllables.length) {
      const text = line.text?.trim();
      if (!text) return;
      l.text = text;
    }
    if (line.lyricsAlignment === 'Right') l.align = 'end';
    const translation = translationOf(line);
    if (translation) l.translation = translation;
    if (line.subLine) {
      const bg = background(line.subLine, start, end);
      if (bg) l.background = bg;
    }
    out.push(l);
  });
  if (!out.length) return null;
  return { sync: out.some((l) => l.syllables.length) ? 'word' : 'line', lyrics: { lines: out } };
}
