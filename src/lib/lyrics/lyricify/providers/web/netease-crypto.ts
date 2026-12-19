// NetEase Cloud Music's "weapi" request envelope: the JSON payload is
// AES-128-CBC encrypted twice (fixed nonce, then a random key), and the random
// key is sent RSA-encrypted (no padding) as encSecKey.
import { toBase64, utf8 } from '../../../codecs/bytes.ts';

const MODULUS = BigInt(
  '0x00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7',
);
const PUBKEY = 0x010001n;
const NONCE = '0CoJUm6Qyw8W8jud';
const IV = utf8('0102030405060708');

async function aesCbc(text: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', utf8(key) as BufferSource, 'AES-CBC', false, ['encrypt']);
  const out = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: IV as BufferSource }, k, utf8(text) as BufferSource);
  return toBase64(new Uint8Array(out));
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let r = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) r = (r * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return r;
}

function rsa(text: string): string {
  const reversed = [...text].reverse().join('');
  let hex = '';
  for (const b of utf8(reversed)) hex += b.toString(16).padStart(2, '0');
  return modPow(BigInt('0x' + hex), PUBKEY, MODULUS)
    .toString(16)
    .padStart(256, '0')
    .slice(-256);
}

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
let secret: { key: string; encSecKey: string } | undefined;

/** Form fields `params` and `encSecKey` for a weapi call. */
export async function weapi(payload: unknown): Promise<{ params: string; encSecKey: string }> {
  if (!secret) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const key = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
    secret = { key, encSecKey: rsa(key) };
  }
  const params = await aesCbc(await aesCbc(JSON.stringify(payload), NONCE), secret.key);
  return { params, encSecKey: secret.encSecKey };
}
