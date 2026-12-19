# Verse

An Apple Music style now-playing screen for Spotify: word-by-word synced lyrics, the flowing album-art background, and playback controls. It controls your Spotify account through the Spotify Web API and finds lyrics from several services.

- **Desktop** (landscape, 820 px and wider): cover art, progress bar and controls on the left, lyrics on the right.
- **Mobile**: cover and song title on top, lyrics in the middle, progress bar and controls at the bottom.
- **PWA**: installable, opens offline, found lyrics are cached.

Try it without a Spotify account at `/?demo`.

## Stack

Svelte 5 and Vite, with [`synced-lyrics`](https://www.npmjs.com/package/synced-lyrics) for the lyrics, background, artwork, progress bar and transport buttons. No router, no CSS framework, no service-worker toolkit. The only server code is a small lyrics proxy (`server/proxy.js`, no dependencies).

## Run it

1. Create an app at <https://developer.spotify.com/dashboard>, enable **Web API**, and add your app's address as a **Redirect URI**, for example `http://127.0.0.1:5173/` for development. Spotify accepts `127.0.0.1` but not `localhost`.
2. `cp .env.example .env` and set `VITE_SPOTIFY_CLIENT_ID`, or leave it empty and type the client ID on the login screen.
3. Run:

```bash
npm install
npm run dev        # http://127.0.0.1:5173, with the proxy at /api/proxy
```

Controlling playback needs Spotify Premium. Reading what's playing works on any account.

### Deploy to Cloudflare Workers (recommended)

One Worker serves the built app as static assets and runs `server/proxy.js` at `/api/proxy` (`server/worker.js`, `wrangler.jsonc`). Only `/api/*` runs the script; every other request is a static file, with SPA fallback to `index.html`.

```bash
npm run deploy          # build + wrangler deploy (asks you to log in the first time)
npm run preview:worker  # the same Worker locally, at http://127.0.0.1:8787
```

**Automatic deploys:** `.github/workflows/ci.yml` checks formatting, lints, type-checks, tests and builds every pull request and push. On `main` it also deploys. It needs the following, under the repository's Settings → Secrets and variables → Actions:

| Name                    | Kind     | Value                                                              |
| ----------------------- | -------- | ------------------------------------------------------------------ |
| `CLOUDFLARE_API_TOKEN`  | secret   | A Cloudflare API token from the "Edit Cloudflare Workers" template |
| `CLOUDFLARE_ACCOUNT_ID` | secret   | Your account ID (Workers & Pages overview, right side)             |
| `SPOTIFY_CLIENT_ID`     | variable | Optional. Built into the app; otherwise users type it at login     |

After the first deploy, add `https://verse.<your-subdomain>.workers.dev/` (or your custom domain) as a Redirect URI in the Spotify app.

### Other hosts

- **Any Node host:** `npm run build && npm start` serves `dist/` and `/api/proxy` on `PORT` (default 8080).
- **Static host plus a separate proxy:** host `dist/` anywhere, and deploy `server/proxy.js` (its default export is a `fetch` handler) to Workers, Deno Deploy or Bun. Build with `VITE_PROXY_URL=https://your-proxy/api/proxy`, and set `VERSE_ALLOWED_ORIGINS=https://your-app` on the proxy.

Without any proxy, only LRCLIB works.

### Why a proxy?

Most lyric services send no CORS headers, and some need headers a web page may not set (User-Agent, Cookie, Referer). The page describes each request as JSON, and the proxy performs it. The proxy only reaches the hosts listed in `server/proxy.js`, follows redirects only within that list, and by default answers only pages from its own origin.

## Lyrics sources

Sources are tried in the order set in **Settings**, which also lets you turn sources off. The first strong match with word timing wins; set "any synced" to stop at line timing instead. All sources are searched at once, but results are accepted in your order. **Choose a source** (the quote button) to pick one for a single song.

| Source              | Timing                                | Translations             | Needs                                                         |
| ------------------- | ------------------------------------- | ------------------------ | ------------------------------------------------------------- |
| Lyricify server     | word / line                           |                          | Spotify tracks only. May refuse clients other than Lyricify.  |
| Apple Music         | word (TTML, duets, background vocals) | when the TTML has them   | Your `media-user-token` cookie from music.apple.com           |
| QQ Music            | word (QRC)                            | Chinese                  | nothing                                                       |
| NetEase Cloud Music | word (YRC) / line                     | Chinese                  | nothing                                                       |
| KuGou Music         | word (KRC)                            | Chinese, when it has one | nothing                                                       |
| Musixmatch          | word (RichSync) / line / plain        |                          | nothing (anonymous token). Often blocks cloud and server IPs. |
| Spotify             | word / line                           |                          | Your `sp_dc` cookie from open.spotify.com                     |
| LRCLIB              | line                                  |                          | nothing. Works without the proxy.                             |
| Soda Music          | ?                                     |                          | Off by default. Only answers from mainland China.             |

Tokens and cookies are kept in your browser's localStorage and sent only to their own service, through your proxy.

Translations are shown under each line, in smaller type (Settings → Translations hides them). QQ Music and NetEase send them as a separate LRC, which `src/lib/lyrics/translations.ts` pairs with the lyrics by start time: the nearest line within 0.6 s, one translation per line, so word-synced lines that start a little off their LRC stamp still get theirs. KuGou's are inside the KRC, and Apple Music's inside the TTML. **Choose a source** marks the sources whose lyrics for this song came with translations, and, among those it didn't need to fetch, the ones that can have them.

The Chinese services translate into Simplified Chinese; Apple Music's translations can be in either script. Settings → Translations converts them, using OpenCC's phrase dictionaries ([opencc-js](https://github.com/nk2028/opencc-js)), which get words right that one-character tables don't (头发 → 頭髮, not 頭發; 皇后 stays 皇后, not 皇後). **繁體中文** converts to Traditional Chinese with Taiwan's usual words (`s2twp`, 视频 → 影片); it's on by default when the browser's first Chinese language is `zh-TW` or `zh-Hant`. **简体中文** converts to Simplified Chinese with Mainland China's usual words (`tw2sp`, 軟體 → 软件); it's on by default for `zh-CN`, `zh-SG` or `zh-Hans`. Each dictionary is a separate chunk, fetched only with its setting on (while the browser is idle, or when a translation needs it) and then kept by the service worker: about 450 kB gzipped for Traditional, about 40 kB for Simplified, since Simplified → Traditional is the direction where one character can become several. Only translations are converted, never the lyrics themselves.

### How a source is chosen

The selection follows Lyricify Mobile 1.6.2. For each source:

1. Use an ID the track already carries, if that's enough: Spotify ID or ISRC.
2. Otherwise search with title, artists and album, then rank the hits with Lyricify's matcher (title, artists, album and duration, with Traditional/Simplified Chinese folded together).
3. Fetch up to three distinct candidates that match at least _Medium_.
4. Return a _High_ match that has the preferred timing; otherwise keep the best fallback. A correct recording with line timing beats a wrong one with word timing.

Credit lines (`作词 : …`) and "Title - Artist" header lines are removed. Spotify's release suffixes ("- Remastered 2011") are stripped before searching.

### Adding a source

1. Add a `ProviderInfo` to `PROVIDERS` in `src/lib/lyrics/providers.ts`:
   - `lookup(track, ctx)` when the track's own IDs are enough;
   - `search(track, ctx)` (ranked hits) and `fetch(hit, track, ctx)` otherwise.

   Return a `Result` built with `fromData(...)` from a parsed `LyricsData`, or with raw TTML/LRC. Throw `ProviderError` for auth, rate-limit or availability failures. Add `settings` fields if it needs a token; they appear in Settings automatically.

2. Add its hosts to `ALLOWED` in `server/proxy.js`.

## Code map

```
server/proxy.js                 the lyrics proxy (web-standard Request → Response)
server/index.js                 zero-dependency production server (dist/ + proxy)
server/worker.js                Cloudflare Worker entry (static assets + proxy)
src/lib/spotify/                PKCE login, Web API calls, the polled player state, ?demo
src/lib/lyrics/providers.ts     the source registry
src/lib/lyrics/resolve.ts       ordering, candidates, fallbacks
src/lib/lyrics/convert.ts       Lyricify's LyricsData → synced-lyrics' model
src/lib/lyrics/lyricify/        TypeScript port of Lyricify Lyrics Helper (see below)
src/components/                 the interface
src/components/ui/              shared controls (Button, IconButton, ChoiceGroup, LineButton, TextField) and small pieces (spinner, scrolling title)
src/lib/motion.ts               spring easings (SwiftUI's duration + bounce) for CSS, WAAPI and Svelte transitions
public/sw.js                    service worker
```

`npm test` runs the parser and matcher tests (real QQ/KuGou/NetEase samples in `test/fixtures/`). `npm run check` type-checks. `npm run format` formats everything with Prettier; CI fails on unformatted files (`npm run format:check`). `npm run lint` runs [oxlint](https://oxc.rs/docs/guide/usage/linter) (ESLint's TypeScript support does not work with TypeScript 7 yet).

## Credits

`src/lib/lyrics/lyricify/` is a TypeScript port of [Lyricify Lyrics Helper](https://github.com/WXRIW/Lyricify-Lyrics-Helper) by WXRIW and contributors, under the Apache License 2.0. It covers the service APIs, searchers, matching, parsers, QRC/KRC decryption and the Chinese conversion table. Each file names its C# source and lists its changes; `src/lib/lyrics/lyricify/NOTICE.md` has the details.
