// TypeScript port of the response handling in Lyricify Lyrics Helper
// Providers/Web/QQMusic/Api.cs (GetLyricsAsync, after the HTTP request) and
// Decrypter/Qrc/Model.cs (QqLyricsResponse)
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../NOTICE.md.
// Changes: the network part stays with the caller (Decrypter/Qrc/Helper.cs is
// only network calls, so it is not ported). `roma` (contentroma) is returned
// as well; the C# maps the element but drops it. A C# FormatException from
// the hex decoder corresponds to non-hex input here; other decode failures
// (bad length, zlib) skip the entry, as in the C#.
import { decryptQrc } from './qrc.ts';
import { create, innerText, recursionFindElement, type XmlNode } from './xml-utils.ts';
import { isLyricsType } from '../helpers/type.ts';

export interface QqLyricsResponse {
  lyrics: string;
  trans: string;
  roma: string;
}

export const VERBATIM_XML_MAPPING_DICT: Record<string, string> = {
  content: 'orig', // 原文
  contentts: 'ts', // 译文
  contentroma: 'roma', // 罗马音
  Lyric_1: 'lyric', // 解压后的内容
};

const isNullOrWhiteSpace = (s: string | null | undefined) => s == null || s.trim() === '';

/** What makes .NET's Convert.ToByte(hex, 16) throw FormatException. */
const isFormatError = (text: string) => /[^0-9a-fA-F]/.test(text);

/** Body of lyric_download.fcg → original, translated and romanized lyrics (QRC or LRC text). */
export async function parseLyricDownloadResponse(responseXml: string): Promise<QqLyricsResponse | null> {
  const resp = responseXml.replaceAll('<!--', '').replaceAll('-->', '');
  const dict = new Map<string, XmlNode>();
  recursionFindElement(create(resp), VERBATIM_XML_MAPPING_DICT, dict);
  const result: QqLyricsResponse = { lyrics: '', trans: '', roma: '' };
  for (const [key, node] of dict) {
    const text = innerText(node);
    if (isNullOrWhiteSpace(text)) continue;
    let decompressText: string;
    if (isFormatError(text)) {
      if (isLyricsType(text, 'Lrc')) decompressText = text ?? '';
      else continue;
    } else {
      try {
        decompressText = (await decryptQrc(text)) ?? '';
      } catch {
        continue;
      }
    }
    let s: string | undefined = '';
    if (decompressText.includes('<?xml')) {
      const doc = create(decompressText);
      const subDict = new Map<string, XmlNode>();
      recursionFindElement(doc, VERBATIM_XML_MAPPING_DICT, subDict);
      const d = subDict.get('lyric');
      if (d) s = d.attributes.get('LyricContent');
    } else {
      s = decompressText;
    }
    if (!isNullOrWhiteSpace(s)) {
      switch (key) {
        case 'orig':
          result.lyrics = s!;
          break;
        case 'ts':
          result.trans = s!;
          break;
        case 'roma':
          result.roma = s!;
          break;
      }
    }
  }
  if (result.lyrics === '' && result.trans === '') return null;
  return result;
}
