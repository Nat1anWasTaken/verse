import 'synced-lyrics'; // <am-icon-button>, <am-progress>, <am-cover>
import 'synced-lyrics/element'; // <am-lyrics>
import 'synced-lyrics/background'; // <am-lyrics-background>
import { mount } from 'svelte';
import App from './App.svelte';
import { installSpringVars } from './lib/motion.ts';
import './app.css';

installSpringVars();

// A tap or click shouldn't leave its button focused: the next shortcut key
// (Space, arrows) would then draw a focus ring around it, or press it again.
// Keyboard focus is untouched, and text fields keep theirs.
addEventListener(
  'pointerup',
  () =>
    setTimeout(() => {
      const el = document.activeElement as HTMLElement | null;
      if (el && el !== document.body && !el.matches('input, textarea, select, [contenteditable]')) el.blur();
    }),
  true,
);
// No zooming on phones and tablets: iOS Safari ignores user-scalable=no, and
// touch-action (app.css) doesn't stop its pinch, but cancelling its gesture
// events does. Trackpad pinches arrive as ctrl+wheel and are left alone.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

mount(App, { target: document.getElementById('app')! });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
