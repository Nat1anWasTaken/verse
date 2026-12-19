// Simplified → Traditional Chinese (Taiwan) for line translations.
//
// The Chinese services translate into Simplified Chinese. Converting one
// character at a time gets many words wrong (头发 → 頭發, 干净 → 幹淨,
// 皇后 → 皇後), so this uses OpenCC's phrase dictionaries through opencc-js
// (OpenCC's s2twp: Taiwan forms and usual Taiwan words, 视频 → 影片).
// They are about 400 kB gzipped, so they're loaded only once a translation
// needs them, as a separate chunk.
import { normalizeLyrics, type LyricLine, type Lyrics, type LyricsInput } from 'synced-lyrics';

type Convert = (text: string) => string;
/** `translation` is in synced-lyrics' types from 2.2 on; typed here so this builds against either. */
type Line = LyricLine & { translation?: string };

let convert: Convert | null = null;
let loading: Promise<Convert> | null = null;

/** Han characters: only translations with some are worth converting. */
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

/** The converter, if it has been loaded. */
export const converter = (): Convert | null => convert;

/** Load the converter (once). Rejects if its chunk can't be fetched, e.g. offline before it was ever used. */
export function loadConverter(): Promise<Convert> {
  loading ??= Promise.all([import('opencc-js/core'), import('opencc-js/from/cn'), import('opencc-js/to/twp')])
    .then(([core, cn, twp]) => (convert = core.ConverterFactory(cn.default, twp.default)))
    .catch((e) => {
      loading = null; // try again next time
      throw e;
    });
  return loading;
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

const done = new WeakMap<object, Lyrics>();
const doneText = new Map<string, Lyrics>();

/**
 * The lyrics with every translation converted. Text (TTML) is parsed first,
 * since its translations live inside it (synced-lyrics reads them from 2.2 on). Results are kept per input, so a
 * song shown again isn't converted again.
 */
export function withTraditionalTranslations(lyrics: LyricsInput, to: Convert): Lyrics {
  const hit = typeof lyrics === 'string' ? doneText.get(lyrics) : done.get(lyrics);
  if (hit) return hit;
  // Only text has to be parsed; the JSON model is converted line by line as it is.
  const source = (typeof lyrics === 'string' ? normalizeLyrics(lyrics).lines : Array.isArray(lyrics) ? lyrics : lyrics.lines) as Line[];
  const lines = source.map((l): Line => (l.translation && HAN.test(l.translation) ? { ...l, translation: to(l.translation) } : l));
  const out = { lines } as Lyrics;
  if (typeof lyrics === 'string') {
    if (doneText.size > 8) doneText.clear();
    doneText.set(lyrics, out);
  } else done.set(lyrics, out);
  return out;
}
