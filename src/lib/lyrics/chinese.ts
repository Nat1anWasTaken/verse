// Simplified ⇄ Traditional Chinese for line translations.
//
// The Chinese services translate into Simplified Chinese; Apple Music sends
// its translations in the storefront's script, which can be Traditional.
// Converting one character at a time gets many words wrong (头发 → 頭發,
// 干净 → 幹淨, 皇后 → 皇後), so this uses OpenCC's phrase dictionaries through
// opencc-js, with each region's usual words:
//   hant — OpenCC's s2twp: Taiwan forms and words (视频 → 影片). About 400 kB
//          gzipped, as Simplified → Traditional is the one-to-many direction.
//   hans — OpenCC's tw2sp: Mainland forms and words (軟體 → 软件). Much smaller.
// Each is loaded only once a translation needs it, as a separate chunk.
import { normalizeLyrics, type LyricLine, type Lyrics, type LyricsInput } from 'synced-lyrics';

/** The script translations are converted to. */
export type Script = 'hant' | 'hans';
type Convert = (text: string) => string;
/** `translation` is in synced-lyrics' types from 2.2 on; typed here so this builds against either. */
type Line = LyricLine & { translation?: string };

const convert: Partial<Record<Script, Convert>> = {};
const loading: Partial<Record<Script, Promise<Convert>>> = {};

/** Han characters: only translations with some are worth converting. */
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

/** The converter to `script`, if it has been loaded. */
export const converter = (script: Script): Convert | null => convert[script] ?? null;

const dictionaries = (script: Script) =>
  script === 'hant'
    ? Promise.all([import('opencc-js/from/cn'), import('opencc-js/to/twp')])
    : Promise.all([import('opencc-js/from/twp'), import('opencc-js/to/cn')]);

/** Load the converter to `script` (once). Rejects if its chunk can't be fetched, e.g. offline before it was ever used. */
export function loadConverter(script: Script): Promise<Convert> {
  return (loading[script] ??= Promise.all([import('opencc-js/core'), dictionaries(script)])
    .then(([core, [from, to]]) => (convert[script] = core.ConverterFactory(from.default, to.default)))
    .catch((e) => {
      delete loading[script]; // try again next time
      throw e;
    }));
}

/** Whether these lyrics have a line translation in any language (TTML is checked for a translation with text). */
export function hasTranslation(lyrics: LyricsInput | null | undefined): boolean {
  if (lyrics == null) return false;
  if (typeof lyrics === 'string') return /<translation\b[\s\S]*?<text\b/.test(lyrics);
  const lines = (Array.isArray(lyrics) ? lyrics : lyrics.lines) as { translation?: string }[];
  return lines.some((l) => !!l.translation?.trim());
}

/** Whether these lyrics have a translation in Chinese characters (TTML is checked for a translations block). */
export function hasChineseTranslation(lyrics: LyricsInput | null | undefined): boolean {
  if (lyrics == null) return false;
  if (typeof lyrics === 'string') return /<translation\b/.test(lyrics) && HAN.test(lyrics);
  const lines = (Array.isArray(lyrics) ? lyrics : lyrics.lines) as { translation?: string }[];
  return lines.some((l) => !!l.translation && HAN.test(l.translation));
}

const done: Record<Script, WeakMap<object, Lyrics>> = { hant: new WeakMap(), hans: new WeakMap() };
const doneText: Record<Script, Map<string, Lyrics>> = { hant: new Map(), hans: new Map() };

/**
 * The lyrics with every translation converted to `script` by `to` (the converter to that script).
 * Text (TTML) is parsed first, since its translations live inside it (synced-lyrics reads them
 * from 2.2 on). Results are kept per input and script, so a song shown again isn't converted again.
 */
export function withConvertedTranslations(lyrics: LyricsInput, script: Script, to: Convert): Lyrics {
  const hit = typeof lyrics === 'string' ? doneText[script].get(lyrics) : done[script].get(lyrics);
  if (hit) return hit;
  // Only text has to be parsed; the JSON model is converted line by line as it is.
  const source = (typeof lyrics === 'string' ? normalizeLyrics(lyrics).lines : Array.isArray(lyrics) ? lyrics : lyrics.lines) as Line[];
  const lines = source.map((l): Line => (l.translation && HAN.test(l.translation) ? { ...l, translation: to(l.translation) } : l));
  const out = { lines } as Lyrics;
  if (typeof lyrics === 'string') {
    if (doneText[script].size > 8) doneText[script].clear();
    doneText[script].set(lyrics, out);
  } else done[script].set(lyrics, out);
  return out;
}
