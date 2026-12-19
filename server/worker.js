// Cloudflare Worker entry: the built app is served as static assets
// (wrangler.jsonc), and only /api/* reaches this script, for the lyrics proxy.
// Page and proxy share one origin, so no CORS or VITE_PROXY_URL is needed.
import { handleProxy } from './proxy.js';

export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> }, VERSE_ALLOWED_ORIGINS?: string }} env
   */
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/proxy') {
      const allowedOrigins = (env.VERSE_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return handleProxy(request, { allowedOrigins });
    }
    return env.ASSETS.fetch(request);
  },
};
