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

// A Home Screen app on iOS, opened from an icon added with black-translucent,
// is laid out shorter than the screen by the status bar's height, leaving a
// black band at the bottom (https://bugs.webkit.org/show_bug.cgi?id=313800).
// The shortfall goes in --viewport-gap, and app.css grows the background into
// it while the layout stays where it is. (`navigator.standalone` is iOS only.)
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement;
  const measure = () => {
    const long = Math.max(screen.width, screen.height);
    const short = Math.min(screen.width, screen.height);
    const gap = Math.round((innerWidth > innerHeight ? short : long) - innerHeight);
    // A status bar's worth; anything else (a keyboard) isn't this.
    if (gap > 0 && gap <= 100) {
      root.style.setProperty('--viewport-gap', `${gap}px`);
      root.dataset.viewportGap = '';
    } else {
      root.style.removeProperty('--viewport-gap');
      delete root.dataset.viewportGap;
    }
  };
  measure();
  addEventListener('resize', measure);
  addEventListener('orientationchange', () => setTimeout(measure, 300));
}

mount(App, { target: document.getElementById('app')! });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
