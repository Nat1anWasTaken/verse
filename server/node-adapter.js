// Bridges Node's http (req, res) to a web-standard `(Request) => Response` handler,
// for `npm start` and for Vite's dev and preview servers.
import { Readable } from 'node:stream';

/**
 * @param {(request: Request) => Promise<Response>} handler
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function toNodeHandler(handler) {
  return async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const host = req.headers.host ?? 'localhost';
    const proto = /** @type {any} */ (req.socket).encrypted ? 'https' : 'http';
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }
    const method = req.method ?? 'GET';
    const request = new Request(`${proto}://${host}${/** @type {any} */ (req).originalUrl ?? req.url}`, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks),
    });
    const response = await handler(request);
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    if (response.body) Readable.fromWeb(/** @type {any} */ (response.body)).pipe(res);
    else res.end();
  };
}
