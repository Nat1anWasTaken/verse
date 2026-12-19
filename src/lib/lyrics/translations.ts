// Line translations that come as a separate LRC next to the lyrics
// (NetEase's `tlyric` / `ytlrc`, QQ Music's `trans`). Not a port.
//
// A translation line belongs to the lyric line that starts at (nearly) the
// same time. Word-synced lines (YRC, QRC) can start a little before or after
// the LRC timestamp their translation was written against, so the nearest
// line within `TOLERANCE_MS` wins, and each line takes one translation.
import type { LineInfo, LyricsData } from './lyricify/models/index.ts';
import { parse as parseLrc } from './lyricify/parsers/lrc.ts';
import { lineStart } from './convert.ts';

/** How far apart a line and its translation may start (ms). */
export const TOLERANCE_MS = 600;

/** Placeholders the services put where a line has no translation. */
const EMPTY = /^[\s/／]*$/;

/**
 * `data` with each line's `translations[lang]` filled from `lrc`, or `data`
 * unchanged when `lrc` has nothing usable. Never throws on a malformed LRC.
 */
export function withTranslations(data: LyricsData, lrc: string | null | undefined, lang = 'zh'): LyricsData {
  if (!data.lines?.length || !lrc?.trim()) return data;
  let parsed: LyricsData;
  try {
    parsed = parseLrc(lrc);
  } catch {
    return data;
  }
  const source = (parsed.lines ?? [])
    .map((l) => ({ t: l.startTime, text: (l.text ?? '').trim() }))
    .filter((x): x is { t: number; text: string } => x.t != null && Number.isFinite(x.t) && !EMPTY.test(x.text))
    .sort((a, b) => a.t - b.t);
  if (!source.length) return data;

  const targets = data.lines
    .map((line, index) => ({ index, t: lineStart(line) }))
    .filter((x): x is { index: number; t: number } => x.t !== undefined)
    .sort((a, b) => a.t - b.t);

  // Both lists are sorted, so the nearest source line for each target is found in one sweep.
  const assigned = new Map<number, { text: string; d: number }>();
  const takenBy = new Map<number, number>(); // source index → target index
  let j = 0;
  for (const target of targets) {
    while (j + 1 < source.length && Math.abs(source[j + 1].t - target.t) <= Math.abs(source[j].t - target.t)) j++;
    const d = Math.abs(source[j].t - target.t);
    if (d > TOLERANCE_MS) continue;
    // A translation goes to the closest line only (a repeated timestamp, or two short lines near one LRC line).
    const prev = takenBy.get(j);
    if (prev !== undefined) {
      if (assigned.get(prev)!.d <= d) continue;
      assigned.delete(prev);
    }
    takenBy.set(j, target.index);
    assigned.set(target.index, { text: source[j].text, d });
  }
  if (!assigned.size) return data;

  const lines = data.lines.map((line, i): LineInfo => {
    const a = assigned.get(i);
    // Don't repeat the line itself (some services "translate" lines that are already in the target language).
    if (!a || sameText(a.text, line)) return line;
    return { ...line, translations: { ...line.translations, [lang]: a.text } };
  });
  return { ...data, lines };
}

const textOf = (l: LineInfo) => (l.syllables?.length ? l.syllables.map((s) => s.text).join('') : (l.text ?? ''));
const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const sameText = (translation: string, line: LineInfo) => norm(translation) === norm(textOf(line));
