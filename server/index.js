// Production server with no dependencies: serves the built app from ./dist and
// the lyrics proxy at /api/proxy.  `npm run build && npm start`
//
// PORT (default 8080), HOST (default 0.0.0.0) and VERSE_ALLOWED_ORIGINS
// (other origins whose pages may use the proxy) come from the environment.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleProxy } from './proxy.js';
import { toNodeHandler } from './node-adapter.js';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const allowedOrigins = (process.env.VERSE_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const proxy = toNodeHandler((r) => handleProxy(r, { allowedOrigins }));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/** @param {string} path */
async function file(path) {
  try {
    const s = await stat(path);
    return s.isFile() ? path : null;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/api/proxy') return proxy(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  let path = join(root, rel);
  if (!path.startsWith(root.endsWith(sep) ? root : root + sep) && path !== root) {
    res.writeHead(400).end();
    return;
  }
  path = (await file(path)) ?? (await file(join(path, 'index.html'))) ?? join(root, 'index.html');
  const type = TYPES[/** @type {keyof typeof TYPES} */ (extname(path))] ?? 'application/octet-stream';
  const immutable = path.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    'content-type': type,
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : await readFile(path));
});
server.listen(Number(process.env.PORT ?? 8080), process.env.HOST ?? '0.0.0.0', () => {
  const a = server.address();
  console.log(`verse on http://${typeof a === 'string' ? a : `${a?.address}:${a?.port}`}`);
});
