import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { handleProxy } from './server/proxy.js';
import { toNodeHandler } from './server/node-adapter.js';

/** Serves the lyrics proxy at /api/proxy under `vite` and `vite preview`, as `npm start` does. */
function lyricsProxy(): Plugin {
  const handler = toNodeHandler((r) => handleProxy(r));
  // Must return nothing: a function returned from these hooks runs as a post-hook.
  const mount = (server: { middlewares: { use: (path: string, fn: typeof handler) => unknown } }) => {
    server.middlewares.use('/api/proxy', handler);
  };
  return { name: 'verse-lyrics-proxy', configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  plugins: [svelte(), lyricsProxy()],
  // Spotify only accepts loopback redirect URIs as 127.0.0.1, not localhost.
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    rollupOptions: {
      // synced-lyrics marks its React binding "use client"; irrelevant here.
      onwarn(warning, warn) {
        if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning);
      },
    },
  },
});
