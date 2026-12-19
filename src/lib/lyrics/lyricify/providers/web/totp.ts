import { utf8 } from '../../../codecs/bytes.ts';

/** RFC 6238 TOTP (HMAC-SHA1, 30 s, 6 digits) with the secret given as text. */
export async function totp(secret: string, unixSeconds: number): Promise<string> {
  const counter = BigInt(Math.floor(unixSeconds / 30));
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, counter);
  const key = await crypto.subtle.importKey('raw', utf8(secret) as BufferSource, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const o = h[h.length - 1] & 0x0f;
  const bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(bin % 1_000_000).padStart(6, '0');
}
