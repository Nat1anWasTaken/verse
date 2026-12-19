// zlib inflate that, like .NET's InflaterInputStream (used by Lyricify Lyrics
// Helper's QRC/KRC decrypters), stops at the end of the compressed stream and
// ignores what follows. QQ Music's decrypted buffer is padded to whole DES
// blocks, so there usually are bytes after the stream; DecompressionStream
// reports those as an error ("trailing junk") after emitting all the output.
// Not a port. See ../NOTICE.md.

const TRAILING = /junk|trailing|extra data/i;

export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  writer.write(data as BufferSource).catch(() => {});
  writer.close().catch(() => {});
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } catch (e) {
    // Only bytes after a complete stream are tolerated; real corruption still throws.
    if (!total || !TRAILING.test(e instanceof Error ? e.message : String(e))) throw e;
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
