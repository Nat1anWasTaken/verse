// KuGou's KRC: base64, a 4-byte "krc1" magic, XOR with a fixed key, then zlib.
// Key from Lyricify Lyrics Helper's Decrypter/Krc (Apache-2.0).
import { fromBase64, fromUtf8, stripBom } from '../../codecs/bytes.ts';
import { inflate } from './inflate.ts';

const KEY = [0x40, 0x47, 0x61, 0x77, 0x5e, 0x32, 0x74, 0x47, 0x51, 0x36, 0x31, 0x2d, 0xce, 0xd2, 0x6e, 0x69];

export async function decryptKrc(base64: string): Promise<string> {
  const data = fromBase64(base64).subarray(4);
  for (let i = 0; i < data.length; i++) data[i] ^= KEY[i % KEY.length];
  return stripBom(fromUtf8(await inflate(data)));
}
