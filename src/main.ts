import 'synced-lyrics'; // <am-icon-button>, <am-progress>, <am-cover>
import 'synced-lyrics/element'; // <am-lyrics>
import 'synced-lyrics/background'; // <am-lyrics-background>
import { mount } from 'svelte';
import App from './App.svelte';
import { installSpringVars } from './lib/motion.ts';
import './app.css';

installSpringVars();
mount(App, { target: document.getElementById('app')! });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
