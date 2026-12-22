<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { Player } from '../lib/spotify/player.svelte.ts';
  import { getDevices, type Device } from '../lib/spotify/api.ts';
  import Controls from './Controls.svelte';
  import Lyrics from './Lyrics.svelte';
  import Settings from './Settings.svelte';
  import SourcesPanel from './SourcesPanel.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import IconButton from './ui/IconButton.svelte';
  import Marquee from './ui/Marquee.svelte';
  import Spinner from './ui/Spinner.svelte';
  import { rise } from '../lib/motion.ts';
  import { watchIdle } from 'synced-lyrics';

  /**
   * `locked` (`?lock`): a display only. Always idle, no controls or cursor, and no input does anything.
   * `still` (`?still`): the background holds still, which saves most of the GPU work. Covers still crossfade.
   */
  let { onlogout, player: given, locked = false, still = false }: { onlogout: () => void; player?: Player; locked?: boolean; still?: boolean } = $props();

  const player = untrack(() => given) ?? new Player();
  const lyrics = new LyricsController();
  /** What fills the lyrics' place: the lyrics, or a panel shown instead of them. */
  let panel = $state<'lyrics' | 'sources' | 'settings'>('lyrics');
  let devices = $state<Device[] | null>(null);

  const toggle = (p: 'sources' | 'settings') => (panel = panel === p ? 'lyrics' : p);
  function logOut() {
    panel = 'lyrics';
    player.stop();
    onlogout();
  }

  function deviceIcon(type: string): IconName {
    const t = type.toLowerCase();
    if (t === 'computer') return 'computer';
    if (t === 'smartphone') return 'phone';
    if (t === 'tablet') return 'tablet';
    if (t === 'tv' || t === 'castvideo' || t === 'stb') return 'tv';
    return 'speaker';
  }

  // Idle (desktop layout only, see the CSS): after 3 s without the pointer
  // moving, with the pointer outside the window, or with the window in the
  // background, the controls fade and the artwork and title settle into the
  // middle of their column. Never while a panel takes the lyrics' place.
  let screen = $state<HTMLElement>();
  let controls = $state<HTMLElement>();
  let idle = $state(false);
  let idleShift = $state(0);
  $effect(() => {
    if (!screen || locked) return;
    const watcher = watchIdle(screen, { attribute: null, onChange: (v) => (idle = v) });
    return () => {
      watcher.stop();
      idle = false;
    };
  });
  // The artwork and title move down by half the controls' height, which centres them.
  $effect(() => {
    const el = controls;
    if (!el) return;
    const ro = new ResizeObserver(() => (idleShift = el.offsetHeight / 2));
    ro.observe(el);
    return () => ro.disconnect();
  });

  const np = $derived(player.nowPlaying);
  const artists = $derived(np?.track.artists.join(', ') ?? '');

  onMount(() => player.start());
  onDestroy(() => player.stop());

  $effect(() => {
    lyrics.spotifyUser = player.userId;
  });
  $effect(() => {
    const track = np?.track ?? null;
    untrack(() => lyrics.load(track));
  });
  $effect(() => {
    if (player.loaded && !np) loadDevices();
  });

  async function loadDevices() {
    try {
      devices = (await getDevices())?.devices ?? [];
    } catch {
      devices = [];
    }
  }

  function onKey(e: KeyboardEvent) {
    if (locked) return;
    if (e.key === 'Escape' && panel !== 'lyrics') {
      panel = 'lyrics';
      return;
    }
    // Keys on a focused control are that control's (only keyboard use leaves one focused).
    if ((e.target as HTMLElement)?.closest('input, textarea, select, button, a, am-icon-button, am-progress')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      player.toggle();
    } else if (e.key === 'ArrowRight' && e.shiftKey) player.next();
    else if (e.key === 'ArrowLeft' && e.shiftKey) player.previous();
    else if (e.key === 'ArrowRight') player.seek(player.position() + 5000);
    else if (e.key === 'ArrowLeft') player.seek(Math.max(0, player.position() - 5000));
  }

  $effect(() => {
    document.title = np ? `${np.track.title} · ${artists}` : 'Verse';
  });
</script>

<svelte:window onkeydown={onKey} />

<am-lyrics-background class="bg" src={np?.coverUrl ?? '/icons/backdrop.png'} paused={still ? '' : undefined} inert={locked}>
  {#if np}
    <div class={['screen', { idle: locked || (idle && panel === 'lyrics'), locked }]} style:--idle-shift="{idleShift}px" bind:this={screen}>
      <div class="art" class:paused={!player.anchor.playing}>
        <am-cover src={np.coverUrl} alt={np.albumName} loading="eager" crossorigin="anonymous"></am-cover>
      </div>

      <header class="meta">
        <am-cover class="thumb" src={np.coverSmallUrl ?? np.coverUrl} alt={np.albumName} loading="eager"></am-cover>
        {#key np.key}
          <div class="titles" in:rise={{ y: 6 }}>
            <h1><Marquee text={np.track.title} /></h1>
            <p><Marquee text={artists} /></p>
          </div>
        {/key}
        <div class="actions">
          <IconButton icon={panel === 'sources' ? 'quote-fill' : 'quote'} size={20} weight={1.6} label="Lyrics source" title="Lyrics source" pressed={panel === 'sources'} onclick={() => toggle('sources')} />
          <IconButton icon="more" label="Settings" title="Settings" pressed={panel === 'settings'} onclick={() => toggle('settings')} />
        </div>
      </header>

      <section class="lyrics" aria-label="Lyrics">
        <div class="lyrics-view" class:away={panel !== 'lyrics'} inert={panel !== 'lyrics'}>
          <Lyrics {player} controller={lyrics} track={np.track} />
        </div>
        {#if panel === 'sources'}
          <SourcesPanel controller={lyrics} track={np.track} onclose={() => (panel = 'lyrics')} />
        {:else if panel === 'settings'}
          <Settings onlogout={logOut} onchange={() => lyrics.load(np?.track ?? null, true)} />
        {/if}
      </section>

      <footer class="controls" bind:this={controls}>
        <Controls {player} />
        {#if player.error}<p class="error" role="status" transition:rise={{ y: -6 }}>{player.error}</p>{/if}
      </footer>
    </div>
  {:else if panel === 'settings'}
    <div class="standalone">
      <Settings onclose={() => (panel = 'lyrics')} onlogout={logOut} onchange={() => {}} />
    </div>
  {:else}
    <div class="empty">
      {#if player.loaded}
        <div class="placeholder" in:rise={{ y: 16 }}><Icon name="note" size={56} weight={1.6} /></div>
        <h1 in:rise={{ delay: 60 }}>Not Playing</h1>
        <p in:rise={{ delay: 100 }}>Start something on Spotify, on any device{devices?.length && !locked ? ', or choose one here' : ''}.</p>
        {#if devices?.length && !locked}
          <div class="devices" in:rise={{ delay: 150 }}>
            <h2>Play On</h2>
            <ul>
              {#each devices as d (d.id ?? d.name)}
                <li>
                  <button disabled={!d.id} onclick={() => d.id && player.transfer(d.id)}>
                    <span class="device-icon"><Icon name={deviceIcon(d.type)} size={20} weight={1.8} /></span>
                    <span class="device-name">
                      <span>{d.name}</span>
                      <small>{d.is_active ? 'Active' : d.type}</small>
                    </span>
                    {#if d.is_active}<span class="active"><Icon name="check" size={16} weight={2.6} /></span>{/if}
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
        {#if player.error}<p class="error" transition:rise>{player.error}</p>{/if}
        {#if !locked}<div class="settings-link" in:rise={{ delay: 200 }}><Button onclick={() => (panel = 'settings')}>Settings</Button></div>{/if}
      {:else}
        <div class="connecting" in:rise>
          <Spinner size={22} />
          <p>Connecting to Spotify…</p>
        </div>
      {/if}
    </div>
  {/if}
</am-lyrics-background>
<!-- Inert content is skipped by hit testing, so the hidden cursor has to come from something over it. -->
{#if locked}<div class="lock"></div>{/if}

<style>
  .bg {
    position: fixed;
    inset: 0;
    display: block;
  }

  .lock {
    position: fixed;
    inset: 0;
    cursor: none;
    touch-action: none;
  }

  /* Mobile: cover and title on top, lyrics in the middle, controls at the bottom.
     The phone's lyrics are 34 pt on a 402 pt screen, and everything (artwork,
     title, lyrics, progress bar) lines up on one margin, 0.95 of the lyric
     size. Both follow the width here, not the lyrics box's height: under
     Safari's toolbars the box is far shorter than the phone's 711 pt, and
     <am-lyrics> sizing itself from the height shrank the lyrics to ~24 px.
     The dvh term only steps in on short screens (landscape, small phones). */
  .screen {
    --lyric-size: clamp(22px, min(8.46vw, 5.6dvh), 44px);
    --gutter: calc(var(--lyric-size) * 0.95);
    /* One of the phone's pt, for the controls (synced-lyrics' --am-unit) and the
       header: the phone's own size on phones (never smaller, so touch targets
       stay full size), and the phone scaled to fit on a portrait tablet. */
    --u: clamp(1px, min(calc(100vw / 402), calc(100dvh / 874)), 2px);
    --am-unit: var(--u);
    position: relative;
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: 'meta' 'lyrics' 'controls';
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  .art {
    grid-area: art;
    display: none;
  }

  .meta {
    grid-area: meta;
    display: flex;
    align-items: center;
    gap: calc(12 * var(--u));
    padding: 16px var(--gutter) 6px;
    min-width: 0;
  }
  .thumb {
    /* 70 pt on the phone; smaller where height is short. */
    --am-cover-size: clamp(44px, min(17.5vw, 10dvh), calc(72 * var(--u)));
    flex: none;
  }
  .titles {
    min-width: 0;
    flex: 1;
  }
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: calc(17 * var(--u));
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.25;
  }
  .titles p {
    margin: 1px 0 0;
    font-size: calc(17 * var(--u));
    line-height: 1.25;
    color: rgb(255 255 255 / 0.6);
    mix-blend-mode: plus-lighter;
  }
  .actions {
    --icon-button-size: calc(30 * var(--u));
    display: flex;
    gap: calc(10 * var(--u));
    flex: none;
  }

  .lyrics {
    grid-area: lyrics;
    min-height: 0;
    position: relative;
    /* Lines past the box would otherwise show through the header and controls. */
    overflow: hidden;
  }
  /* The lyrics step back out of focus while a panel takes their place. */
  .lyrics-view {
    position: absolute;
    inset: 0;
    transition:
      opacity 0.3s ease,
      transform var(--spring-smooth-ms) var(--spring-smooth),
      filter 0.3s ease;
  }
  .lyrics-view.away {
    opacity: 0;
    transform: scale(0.96);
    filter: blur(10px);
    pointer-events: none;
  }
  .standalone {
    position: relative;
    height: 100%;
    max-width: 720px;
    margin: 0 auto;
    padding: max(16px, env(safe-area-inset-top)) 0 0;
  }
  .standalone :global(.panel) {
    top: max(16px, env(safe-area-inset-top));
  }

  .controls {
    grid-area: controls;
    padding: 4px var(--gutter) max(20px, env(safe-area-inset-bottom));
  }

  .error {
    margin: 8px auto 0;
    width: fit-content;
    max-width: 100%;
    padding: 6px 12px;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.25);
    text-align: center;
    font-size: 13px;
    line-height: 1.35;
    color: #ffb4a8;
  }

  .screen.locked :global(.retry) {
    display: none;
  }
  /* Locked: idle only exists in the desktop layout, which keeps the controls'
     room. Here they go altogether, and the title and lyrics take it. */
  @media not ((min-width: 820px) and (orientation: landscape)) {
    .screen.locked .actions,
    .screen.locked .controls :global(.wrap) {
      display: none;
    }
  }

  /* Desktop: Apple Music's full-screen layout, measured at 1920 × 1080. A
     column of the phone's large layout (artwork, title, progress bar,
     transport), 31.9 % of the width, centred 22.5 % from the left and
     vertically centred; the lyrics fill the height from 44.7 % across. The
     column is the phone's 338 pt wide, so one pt is its width / 338 (1.81 px at
     1920 × 1080). On short windows the column shrinks to fit the height (it is
     1.516 × as tall as wide, and keeps 7 % above and below). */
  @media (min-width: 820px) and (orientation: landscape) {
    .screen {
      --col: min(31.875vw, calc(100dvh * 0.86 / 1.516));
      --u: calc(var(--col) / 338);
      grid-template-columns: calc(22.5vw - var(--col) / 2) var(--col) minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) auto auto auto minmax(0, 1fr);
      grid-template-areas: '. . lyrics' '. art lyrics' '. meta lyrics' '. controls lyrics' '. . lyrics';
      padding-inline: 0;
    }
    .art {
      display: block;
    }
    /* Paused, the artwork sinks back, as on the phone; playing, it springs forward. */
    .art am-cover {
      --am-cover-size: var(--col);
      display: block;
      box-shadow: 0 calc(30 * var(--u)) calc(80 * var(--u)) rgb(0 0 0 / 0.38);
      transition:
        transform var(--spring-bouncy-ms) var(--spring-bouncy),
        box-shadow var(--spring-bouncy-ms) ease;
    }
    .art.paused am-cover {
      transform: scale(0.8);
      box-shadow: 0 calc(14 * var(--u)) calc(34 * var(--u)) rgb(0 0 0 / 0.22);
      transition:
        transform var(--spring-smooth-ms) var(--spring-smooth),
        box-shadow var(--spring-smooth-ms) ease;
    }
    .meta,
    .controls {
      width: var(--col);
      padding-inline: 0;
    }
    /* Title and artist, 20 pt with baselines 24 pt apart, the title's capitals 35.9 pt under the artwork. */
    .meta {
      padding-top: calc(28.5 * var(--u));
      padding-bottom: 0;
    }
    .thumb {
      display: none;
    }
    h1,
    .titles p {
      font-size: calc(20 * var(--u));
      line-height: 1.2;
    }
    .titles p {
      margin-top: 0;
    }
    /* Round buttons 28.7 pt across, centred 46 pt apart, the last ending at the column's edge. */
    .actions {
      --icon-button-size: calc(28.7 * var(--u));
      gap: calc(17.3 * var(--u));
    }
    /* Progress bar centred 100.5 pt under the artwork; transport buttons centred 160.7 pt under it, 70.7 pt apart. */
    .controls {
      --controls-gap: 0px;
      --transport-gap: calc((70.7 - 61.6) * var(--u));
      --transport-top: calc(1 * var(--u));
      padding-top: calc(20.5 * var(--u));
      padding-bottom: 0;
    }
    .lyrics {
      margin-left: calc(22.2vw - var(--col) / 2);
    }

    /* Idle: the progress bar, transport and the title's buttons fade, the title
       widens over the buttons' room to the column's end, and the artwork and
       title slide down by half the controls' height. Each fade and move is on
       the element that carries plus-lighter: opacity or a transform on a
       wrapper would isolate the blend while it runs. */
    /* translate is set awake too (to 0), so the title is composited the same way
       whether or not it has moved, and doesn't change brightness as it starts. */
    .art,
    h1,
    .titles p {
      translate: 0 0;
      transition: translate 0.7s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .titles {
      transition: margin-right 0.7s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .controls :global(am-progress),
    .controls :global(am-icon-button) {
      transition:
        opacity 0.35s ease 0.1s,
        visibility 0s;
    }
    /* IconButton keeps its press spring (from .press) alongside the fade. */
    .actions :global(.icon-button) {
      transition:
        transform var(--spring-bouncy-ms) var(--spring-bouncy),
        background-color 0.25s ease,
        opacity 0.35s ease 0.1s,
        visibility 0s;
    }
    /* --lyrics-cursor reaches the lyric lines inside <am-lyrics>' shadow root,
       which set their own cursor and so don't inherit this one (see Lyrics). */
    .screen.idle {
      cursor: none;
      --lyrics-cursor: none;
    }
    .screen.idle .art,
    .screen.idle h1,
    .screen.idle .titles p {
      translate: 0 var(--idle-shift);
    }
    /* The buttons (2 × 28.7 pt, 17.3 pt apart) and the 12 pt gap before them. */
    .screen.idle .titles {
      margin-right: calc(-86.7 * var(--u));
    }
    .screen.idle .controls :global(am-progress),
    .screen.idle .controls :global(am-icon-button),
    .screen.idle .actions :global(.icon-button) {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition:
        transform var(--spring-bouncy-ms) var(--spring-bouncy),
        background-color 0.25s ease,
        opacity 0.35s ease,
        visibility 0s 0.35s;
    }
  }
  @media (min-width: 820px) and (orientation: landscape) and (prefers-reduced-motion: reduce) {
    .art,
    h1,
    .titles p,
    .titles {
      transition: none;
    }
  }

  /* Nothing playing. */
  .empty {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: max(24px, env(safe-area-inset-top)) 24px max(24px, env(safe-area-inset-bottom));
    text-align: center;
  }
  .placeholder {
    width: 132px;
    height: 132px;
    display: grid;
    place-items: center;
    margin-bottom: 14px;
    border-radius: 18px;
    background: linear-gradient(160deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0.06));
    color: rgb(255 255 255 / 0.55);
    mix-blend-mode: plus-lighter;
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.25);
  }
  .empty h1 {
    font-size: 22px;
    font-weight: 700;
  }
  .empty > p {
    margin: 0;
    max-width: 320px;
    font-size: 15px;
    line-height: 1.4;
    color: rgb(255 255 255 / 0.6);
    mix-blend-mode: plus-lighter;
  }
  .devices {
    width: min(360px, 100%);
    margin-top: 22px;
    text-align: left;
  }
  .devices h2 {
    margin: 0 0 7px 16px;
    font-size: 13px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    color: rgb(255 255 255 / 0.5);
    mix-blend-mode: plus-lighter;
  }
  .devices ul {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
    border-radius: 14px;
    background: rgb(255 255 255 / 0.1);
    mix-blend-mode: plus-lighter;
  }
  .devices li + li {
    box-shadow: 0 -0.5px 0 rgb(255 255 255 / 0.12);
  }
  .devices button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    padding: 8px 16px 8px 12px;
    border: 0;
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.3s ease;
  }
  .devices button:hover {
    background: rgb(255 255 255 / 0.06);
  }
  .devices button:active:not(:disabled) {
    background: rgb(255 255 255 / 0.14);
    transition-duration: 0s;
  }
  .devices button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .device-icon {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    flex: none;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.14);
  }
  .device-name {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  .device-name span {
    font-size: 17px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .device-name small {
    font-size: 13px;
    color: rgb(255 255 255 / 0.55);
  }
  .active {
    display: grid;
  }
  .settings-link {
    margin-top: 22px;
  }
  .connecting {
    display: grid;
    justify-items: center;
    gap: 12px;
    color: rgb(255 255 255 / 0.7);
    mix-blend-mode: plus-lighter;
  }
  .connecting p {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
  }
</style>
