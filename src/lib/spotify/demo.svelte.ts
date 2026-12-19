// `?demo`: a stand-in for Spotify with a local clock, to try the interface
// without an account. Lyrics still come from the real providers.
import { Player } from './player.svelte.ts';

const TRACKS = [
  { title: 'Yellow', artists: ['Coldplay'], album: 'Parachutes', durationMs: 266773, isrc: 'GBAYE0000351' },
  { title: '晴天', artists: ['周杰倫'], album: '葉惠美', durationMs: 269000 },
  { title: 'Bohemian Rhapsody - Remastered 2011', artists: ['Queen'], album: 'A Night At The Opera (2011 Remaster)', durationMs: 354320 },
];

export class DemoPlayer extends Player {
  #i = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  override start() {
    this.loaded = true;
    this.#load(
      Number(new URLSearchParams(location.search).get('demo')) || 0,
      Number(new URLSearchParams(location.search).get('t') ?? 0) * 1000,
    );
    this.#timer = setInterval(() => {
      if (this.anchor.playing && this.position() >= this.durationMs) this.next();
    }, 500);
  }

  override stop() {
    clearInterval(this.#timer);
  }

  #load(i: number, at = 0) {
    this.#i = (i + TRACKS.length) % TRACKS.length;
    const t = TRACKS[this.#i];
    this.nowPlaying = { key: `demo:${this.#i}`, track: t, albumName: t.album, coverUrl: '/icons/demo-cover.jpg' };
    this.anchor = { progressMs: at, at: performance.now(), playing: true };
  }

  override async toggle() {
    this.anchor = { progressMs: this.position(), at: performance.now(), playing: !this.anchor.playing };
  }
  override async next() {
    this.#load(this.#i + 1);
  }
  override async previous() {
    if (this.position() > 3000) return this.seek(0);
    this.#load(this.#i - 1);
  }
  override async seek(ms: number) {
    this.anchor = { progressMs: ms, at: performance.now(), playing: this.anchor.playing };
  }
}
