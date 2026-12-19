// TypeScript port of Lyricify Lyrics Helper Parsers/MusixmatchParser.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: JObject navigation is plain object access. `ts`/`te` are C# floats,
// so `(int)(ts * 1000)` is computed in single precision (Math.fround) to round
// the same way.
import { lineInfo, syllableLine, type LineInfo, type LyricsData, type SyllableInfo } from '../models/index.ts';
import { parseLyrics as parseLrcLyrics } from './lrc.ts';
import type { RichSyncedLine } from './models/musixmatch.ts';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const getMessage = (call: unknown): Obj | undefined => (isObj(call) && isObj(call.message) ? call.message : undefined);
const getBody = (call: unknown): Obj | undefined => {
  const m = getMessage(call);
  return m && isObj(m.body) ? m.body : undefined;
};
function checkHeader200(getObj: unknown): boolean {
  const m = getMessage(getObj);
  const header = m && isObj(m.header) ? m.header : undefined;
  return Number.isInteger(header?.status_code) && header!.status_code === 200;
}
/** `JToken.Value<string>()`: scalars as text. */
const str = (v: unknown): string | undefined => (v == null || typeof v === 'object' ? undefined : String(v));
const ms = (seconds: number) => Math.trunc(Math.fround(Math.fround(seconds) * 1000));

export function parse(rawJson: string, ignoreSyllable = false): LyricsData | null {
  const jsonObj = JSON.parse(rawJson);
  const calls = jsonObj?.message?.body?.macro_calls;
  if (!isObj(calls)) return null;

  let trackGet = calls['track.richsync.get'];
  if (!ignoreSyllable && checkHeader200(trackGet)) {
    const body = getBody(trackGet);
    const richsync = isObj(body?.richsync) ? body!.richsync : undefined;
    const lyrics = str(richsync?.richsync_body);
    const list = lyrics ? (JSON.parse(lyrics) as RichSyncedLine[] | null) : null;
    if (lyrics && Array.isArray(list)) {
      const lines: LineInfo[] = [];
      for (const line of list) {
        const syllables: SyllableInfo[] = [];
        const start = ms(line.ts);
        for (let i = 0; i < line.l.length; i++) {
          syllables.push({
            startTime: start + Math.trunc(line.l[i].o * 1000),
            endTime: i + 1 < line.l.length ? start + Math.trunc(line.l[i + 1].o * 1000) : ms(line.te),
            text: line.l[i].c,
          });
        }
        lines.push(syllableLine(syllables));
      }
      const lyricsData: LyricsData = { file: { type: 'Musixmatch', syncTypes: 'SyllableSynced' }, lines, trackMetadata: {} };
      const language = str(richsync?.richssync_language) ?? str(richsync?.richsync_language);
      if (language !== undefined) lyricsData.trackMetadata!.language = [language];
      return lyricsData;
    }
  }

  trackGet = calls['track.subtitles.get'];
  if (checkHeader200(trackGet)) {
    const body = getBody(trackGet);
    const list = body?.subtitle_list;
    if (Array.isArray(list) && list.length > 0) {
      const subtitle = str(list[0]?.subtitle?.subtitle_body);
      if (subtitle) {
        const lines = parseLrcLyrics(subtitle);
        const lyricsData: LyricsData = { file: { type: 'Musixmatch', syncTypes: 'LineSynced' }, lines, trackMetadata: {} };
        const language = str(list[0]?.subtitle?.subtitle_language);
        if (language !== undefined) lyricsData.trackMetadata!.language = [language];
        return lyricsData;
      }
    }
  }

  trackGet = calls['track.lyrics.get'];
  if (checkHeader200(trackGet)) {
    const body = getBody(trackGet);
    const lyrics = isObj(body?.lyrics) ? str(body!.lyrics.lyrics_body) : undefined;
    if (lyrics) {
      const list = lyrics
        .trim()
        .split('\n')
        .map((line) => lineInfo(line));
      return { file: { type: 'Musixmatch', syncTypes: 'Unsynced' }, lines: list };
    }
  }
  return null;
}
