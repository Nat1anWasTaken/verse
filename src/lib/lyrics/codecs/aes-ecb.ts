// AES-128-ECB with PKCS#7 padding. WebCrypto only offers CBC, but CBC with a
// zero IV over a single block is that block's ECB encryption, so each block is
// encrypted on its own. Payloads here are a few hundred bytes.
export async function aesEcbEncrypt(data: Uint8Array, key: Uint8Array): Promise<Uint8Array> {
  const pad = 16 - (data.length % 16);
  const padded = new Uint8Array(data.length + pad);
  padded.set(data);
  padded.fill(pad, data.length);
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-CBC', false, ['encrypt']);
  const iv = new Uint8Array(16);
  const out = new Uint8Array(padded.length);
  for (let i = 0; i < padded.length; i += 16) {
    const block = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, k, padded.subarray(i, i + 16) as BufferSource);
    out.set(new Uint8Array(block, 0, 16), i);
  }
  return out;
}
