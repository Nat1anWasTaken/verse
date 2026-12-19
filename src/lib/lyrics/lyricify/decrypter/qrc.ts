// QQ Music's QRC lyrics are zlib-compressed, then encrypted with a triple DES
// whose bit permutations differ from the standard (so WebCrypto can't help).
// Ported from Lyricify Lyrics Helper's Decrypter/Qrc (Apache-2.0,
// https://github.com/WXRIW/Lyricify-Lyrics-Helper).
import { fromHex, fromUtf8, stripBom } from '../../codecs/bytes.ts';
import { inflate } from './inflate.ts';

const ENCRYPT = 1;
const DECRYPT = 0;
const KEY = new TextEncoder().encode('!@#)(*$%123ZXC!@!@#)(NHL');

const bitnum = (a: Uint8Array, b: number, c: number) =>
  (((a[((b / 32) | 0) * 4 + 3 - (((b % 32) / 8) | 0)] >> (7 - (b % 8))) & 1) << c) >>> 0;
const bitnumintr = (a: number, b: number, c: number) => ((a >>> (31 - b)) & 1) << c;
const bitnumintl = (a: number, b: number, c: number) => ((a << b) & 0x80000000) >>> c;
const sboxbit = (a: number) => (a & 0x20) | ((a & 0x1f) >> 1) | ((a & 0x01) << 4);

// prettier-ignore
const SBOX = [
  [14,4,13,1,2,15,11,8,3,10,6,12,5,9,0,7,0,15,7,4,14,2,13,1,10,6,12,11,9,5,3,8,4,1,14,8,13,6,2,11,15,12,9,7,3,10,5,0,15,12,8,2,4,9,1,7,5,11,3,14,10,0,6,13],
  [15,1,8,14,6,11,3,4,9,7,2,13,12,0,5,10,3,13,4,7,15,2,8,15,12,0,1,10,6,9,11,5,0,14,7,11,10,4,13,1,5,8,12,6,9,3,2,15,13,8,10,1,3,15,4,2,11,6,7,12,0,5,14,9],
  [10,0,9,14,6,3,15,5,1,13,12,7,11,4,2,8,13,7,0,9,3,4,6,10,2,8,5,14,12,11,15,1,13,6,4,9,8,15,3,0,11,1,2,12,5,10,14,7,1,10,13,0,6,9,8,7,4,15,14,3,11,5,2,12],
  [7,13,14,3,0,6,9,10,1,2,8,5,11,12,4,15,13,8,11,5,6,15,0,3,4,7,2,12,1,10,14,9,10,6,9,0,12,11,7,13,15,1,3,14,5,2,8,4,3,15,0,6,10,10,13,8,9,4,5,11,12,7,2,14],
  [2,12,4,1,7,10,11,6,8,5,3,15,13,0,14,9,14,11,2,12,4,7,13,1,5,0,15,10,3,9,8,6,4,2,1,11,10,13,7,8,15,9,12,5,6,3,0,14,11,8,12,7,1,14,2,13,6,15,0,9,10,4,5,3],
  [12,1,10,15,9,2,6,8,0,13,3,4,14,7,5,11,10,15,4,2,7,12,9,5,6,1,13,14,0,11,3,8,9,14,15,5,2,8,12,3,7,0,4,10,1,13,11,6,4,3,2,12,9,5,15,10,11,14,1,7,6,0,8,13],
  [4,11,2,14,15,0,8,13,3,12,9,7,5,10,6,1,13,0,11,7,4,9,1,10,14,3,5,12,2,15,8,6,1,4,11,13,12,3,7,14,10,15,6,8,0,5,9,2,6,11,13,8,1,4,10,7,9,5,0,15,14,2,3,12],
  [13,2,8,4,6,15,11,1,10,9,3,14,5,0,12,7,1,15,13,8,10,3,7,4,12,5,6,11,0,14,9,2,7,11,4,1,9,12,14,2,0,6,10,13,15,3,5,8,2,1,14,7,4,10,8,13,15,12,9,0,3,5,6,11],
];
const SHIFT = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
// prettier-ignore
const PERM_C = [56,48,40,32,24,16,8,0,57,49,41,33,25,17,9,1,58,50,42,34,26,18,10,2,59,51,43,35];
// prettier-ignore
const PERM_D = [62,54,46,38,30,22,14,6,61,53,45,37,29,21,13,5,60,52,44,36,28,20,12,4,27,19,11,3];
// prettier-ignore
const COMPRESSION = [13,16,10,23,0,4,2,27,14,5,20,9,22,18,11,3,25,7,15,6,26,19,12,1,40,51,30,36,46,54,29,39,50,44,32,47,43,48,38,55,33,52,45,41,49,35,28,31];
// prettier-ignore
const IP0 = [57,49,41,33,25,17,9,1,59,51,43,35,27,19,11,3,61,53,45,37,29,21,13,5,63,55,47,39,31,23,15,7];
// prettier-ignore
const P = [15,6,19,20,28,11,27,16,0,14,22,25,4,17,30,9,1,7,23,13,31,26,2,8,18,12,29,5,21,10,3,24];

type Schedule = Uint8Array[];

function keySchedule(key: Uint8Array, schedule: Schedule, mode: number) {
  let C = 0;
  let D = 0;
  for (let i = 0, j = 31; i < 28; ++i, --j) C = (C | bitnum(key, PERM_C[i], j)) >>> 0;
  for (let i = 0, j = 31; i < 28; ++i, --j) D = (D | bitnum(key, PERM_D[i], j)) >>> 0;
  for (let i = 0; i < 16; ++i) {
    C = (((C << SHIFT[i]) | (C >>> (28 - SHIFT[i]))) & 0xfffffff0) >>> 0;
    D = (((D << SHIFT[i]) | (D >>> (28 - SHIFT[i]))) & 0xfffffff0) >>> 0;
    const k = schedule[mode === DECRYPT ? 15 - i : i];
    k.fill(0);
    let j = 0;
    for (; j < 24; ++j) k[(j / 8) | 0] |= bitnumintr(C, COMPRESSION[j], 7 - (j % 8));
    for (; j < 48; ++j) k[(j / 8) | 0] |= bitnumintr(D, COMPRESSION[j] - 27, 7 - (j % 8));
  }
}

function ip(input: Uint8Array): [number, number] {
  let s0 = 0;
  let s1 = 0;
  for (let i = 0; i < 32; i++) {
    s0 |= bitnum(input, IP0[i], 31 - i);
    s1 |= bitnum(input, IP0[i] - 1, 31 - i);
  }
  return [s0 >>> 0, s1 >>> 0];
}

// The eight rows line up bit for bit; keep them one per line.
// prettier-ignore
function invIp(s0: number, s1: number, out: Uint8Array) {
  out[3] = bitnumintr(s1, 7, 7) | bitnumintr(s0, 7, 6) | bitnumintr(s1, 15, 5) | bitnumintr(s0, 15, 4) | bitnumintr(s1, 23, 3) | bitnumintr(s0, 23, 2) | bitnumintr(s1, 31, 1) | bitnumintr(s0, 31, 0);
  out[2] = bitnumintr(s1, 6, 7) | bitnumintr(s0, 6, 6) | bitnumintr(s1, 14, 5) | bitnumintr(s0, 14, 4) | bitnumintr(s1, 22, 3) | bitnumintr(s0, 22, 2) | bitnumintr(s1, 30, 1) | bitnumintr(s0, 30, 0);
  out[1] = bitnumintr(s1, 5, 7) | bitnumintr(s0, 5, 6) | bitnumintr(s1, 13, 5) | bitnumintr(s0, 13, 4) | bitnumintr(s1, 21, 3) | bitnumintr(s0, 21, 2) | bitnumintr(s1, 29, 1) | bitnumintr(s0, 29, 0);
  out[0] = bitnumintr(s1, 4, 7) | bitnumintr(s0, 4, 6) | bitnumintr(s1, 12, 5) | bitnumintr(s0, 12, 4) | bitnumintr(s1, 20, 3) | bitnumintr(s0, 20, 2) | bitnumintr(s1, 28, 1) | bitnumintr(s0, 28, 0);
  out[7] = bitnumintr(s1, 3, 7) | bitnumintr(s0, 3, 6) | bitnumintr(s1, 11, 5) | bitnumintr(s0, 11, 4) | bitnumintr(s1, 19, 3) | bitnumintr(s0, 19, 2) | bitnumintr(s1, 27, 1) | bitnumintr(s0, 27, 0);
  out[6] = bitnumintr(s1, 2, 7) | bitnumintr(s0, 2, 6) | bitnumintr(s1, 10, 5) | bitnumintr(s0, 10, 4) | bitnumintr(s1, 18, 3) | bitnumintr(s0, 18, 2) | bitnumintr(s1, 26, 1) | bitnumintr(s0, 26, 0);
  out[5] = bitnumintr(s1, 1, 7) | bitnumintr(s0, 1, 6) | bitnumintr(s1, 9, 5) | bitnumintr(s0, 9, 4) | bitnumintr(s1, 17, 3) | bitnumintr(s0, 17, 2) | bitnumintr(s1, 25, 1) | bitnumintr(s0, 25, 0);
  out[4] = bitnumintr(s1, 0, 7) | bitnumintr(s0, 0, 6) | bitnumintr(s1, 8, 5) | bitnumintr(s0, 8, 4) | bitnumintr(s1, 16, 3) | bitnumintr(s0, 16, 2) | bitnumintr(s1, 24, 1) | bitnumintr(s0, 24, 0);
}

const lrg = new Uint8Array(6);
function f(state: number, key: Uint8Array): number {
  // prettier-ignore
  const t1 =
    bitnumintl(state, 31, 0) | ((state & 0xf0000000) >>> 1) | bitnumintl(state, 4, 5) | bitnumintl(state, 3, 6) |
    ((state & 0x0f000000) >>> 3) | bitnumintl(state, 8, 11) | bitnumintl(state, 7, 12) | ((state & 0x00f00000) >>> 5) |
    bitnumintl(state, 12, 17) | bitnumintl(state, 11, 18) | ((state & 0x000f0000) >>> 7) | bitnumintl(state, 16, 23);
  // prettier-ignore
  const t2 =
    bitnumintl(state, 15, 0) | ((state & 0x0000f000) << 15) | bitnumintl(state, 20, 5) | bitnumintl(state, 19, 6) |
    ((state & 0x00000f00) << 13) | bitnumintl(state, 24, 11) | bitnumintl(state, 23, 12) | ((state & 0x000000f0) << 11) |
    bitnumintl(state, 28, 17) | bitnumintl(state, 27, 18) | ((state & 0x0000000f) << 9) | bitnumintl(state, 0, 23);
  lrg[0] = ((t1 >>> 24) & 0xff) ^ key[0];
  lrg[1] = ((t1 >>> 16) & 0xff) ^ key[1];
  lrg[2] = ((t1 >>> 8) & 0xff) ^ key[2];
  lrg[3] = ((t2 >>> 24) & 0xff) ^ key[3];
  lrg[4] = ((t2 >>> 16) & 0xff) ^ key[4];
  lrg[5] = ((t2 >>> 8) & 0xff) ^ key[5];
  const s =
    ((SBOX[0][sboxbit(lrg[0] >> 2)] << 28) |
      (SBOX[1][sboxbit(((lrg[0] & 0x03) << 4) | (lrg[1] >> 4))] << 24) |
      (SBOX[2][sboxbit(((lrg[1] & 0x0f) << 2) | (lrg[2] >> 6))] << 20) |
      (SBOX[3][sboxbit(lrg[2] & 0x3f)] << 16) |
      (SBOX[4][sboxbit(lrg[3] >> 2)] << 12) |
      (SBOX[5][sboxbit(((lrg[3] & 0x03) << 4) | (lrg[4] >> 4))] << 8) |
      (SBOX[6][sboxbit(((lrg[4] & 0x0f) << 2) | (lrg[5] >> 6))] << 4) |
      SBOX[7][sboxbit(lrg[5] & 0x3f)]) >>>
    0;
  let r = 0;
  for (let i = 0; i < 32; i++) r |= bitnumintl(s, P[i], i);
  return r >>> 0;
}

function crypt(input: Uint8Array, output: Uint8Array, key: Schedule) {
  let [s0, s1] = ip(input);
  for (let idx = 0; idx < 15; ++idx) {
    const t = s1;
    s1 = (f(s1, key[idx]) ^ s0) >>> 0;
    s0 = t;
  }
  s0 = (f(s1, key[15]) ^ s0) >>> 0;
  invIp(s0, s1, output);
}

const newSchedule = (): Schedule => Array.from({ length: 16 }, () => new Uint8Array(6));

function tripleDesKeySetup(key: Uint8Array, mode: number): Schedule[] {
  const s = [newSchedule(), newSchedule(), newSchedule()];
  if (mode === ENCRYPT) {
    keySchedule(key.subarray(0), s[0], mode);
    keySchedule(key.subarray(8), s[1], DECRYPT);
    keySchedule(key.subarray(16), s[2], mode);
  } else {
    keySchedule(key.subarray(0), s[2], mode);
    keySchedule(key.subarray(8), s[1], ENCRYPT);
    keySchedule(key.subarray(16), s[0], mode);
  }
  return s;
}

/** Decrypt the hex `content` of QQ Music's lyric_download.fcg into QRC text (or the XML that wraps it). */
export async function decryptQrc(hex: string): Promise<string> {
  const data = fromHex(hex);
  const out = new Uint8Array(data.length);
  const schedule = tripleDesKeySetup(KEY, DECRYPT);
  const block = new Uint8Array(8);
  for (let i = 0; i + 8 <= data.length; i += 8) {
    crypt(data.subarray(i, i + 8), block, schedule[0]);
    crypt(block, block, schedule[1]);
    crypt(block, block, schedule[2]);
    out.set(block, i);
  }
  return stripBom(fromUtf8(await inflate(out)));
}
