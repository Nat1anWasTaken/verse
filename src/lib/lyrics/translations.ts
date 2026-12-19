// Line translations that come as a separate LRC next to the lyrics
// (NetEase's `tlyric` / `ytlrc`, QQ Music's `trans`). Not a port.
//
// A translation line belongs to the lyric line that starts at (nearly) the
// same time. Word-synced lines (YRC, QRC) can start a little before or after
// the LRC timestamp their translation was written against, so pairs within
// `TOLERANCE_MS` are matched closest first, one translation per line.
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

  // Every (translation, line) pair within the tolerance, closest first; a pair is taken when
  // neither side is taken yet. So each translation goes to the closest line still free (a
  // repeated timestamp, or two short lines near one LRC line), and one that loses its nearest
  // line to a closer translation still gets the next one within reach. Both lists are sorted,
  // so the pairs come from a window that slides along the lyrics.
  const pairs: { s: number; t: number; d: number }[] = [];
  let lo = 0;
  source.forEach((src, si) => {
    while (lo < targets.length && targets[lo].t < src.t - TOLERANCE_MS) lo++;
    for (let ti = lo; ti < targets.length && targets[ti].t <= src.t + TOLERANCE_MS; ti++)
      pairs.push({ s: si, t: ti, d: Math.abs(targets[ti].t - src.t) });
  });
  pairs.sort((a, b) => a.d - b.d || a.s - b.s);
  const assigned = new Map<number, string>(); // line index → translation
  const usedSource = new Set<number>();
  const usedTarget = new Set<number>();
  for (const { s, t } of pairs) {
    if (usedSource.has(s) || usedTarget.has(t)) continue;
    usedSource.add(s);
    usedTarget.add(t);
    assigned.set(targets[t].index, source[s].text);
  }
  if (!assigned.size) return data;

  const lines = data.lines.map((line, i): LineInfo => {
    const text = assigned.get(i);
    // Don't repeat the line itself (some services "translate" lines that are already in the target language).
    if (!text || sameText(text, line)) return line;
    return { ...line, translations: { ...line.translations, [lang]: text } };
  });
  return { ...data, lines };
}

const textOf = (l: LineInfo) => (l.syllables?.length ? l.syllables.map((s) => s.text).join('') : (l.text ?? ''));
const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();
const sameText = (translation: string, line: LineInfo) => norm(translation) === norm(textOf(line));
