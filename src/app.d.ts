/// <reference types="svelte" />
/// <reference types="vite/client" />
import type { HTMLAttributes } from 'svelte/elements';

interface ImportMetaEnv {
  readonly VITE_SPOTIFY_CLIENT_ID?: string;
  readonly VITE_PROXY_URL?: string;
}

type El = HTMLAttributes<HTMLElement> & Record<string, unknown>;

declare module 'svelte/elements' {
  interface SvelteHTMLElements {
    'am-lyrics': El;
    'am-lyrics-background': El;
    'am-progress': El;
    'am-icon-button': El;
    'am-cover': El;
  }
}
