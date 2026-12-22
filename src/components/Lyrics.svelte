<script lang="ts">
  import type { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import type { Track } from '../lib/lyrics/types.ts';
  import type { Player } from '../lib/spotify/player.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { converter, hasChineseTranslation, loadConverter, withConvertedTranslations, type Script } from '../lib/lyrics/chinese.ts';
  import { untrack } from 'svelte';
  import { fade, rise } from '../lib/motion.ts';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';

  let { player, controller, track }: { player: Player; controller: LyricsController; track: Track } = $props();

  let el = $state<(HTMLElement & { lyrics: unknown; syncTime(t: number, playing?: boolean): void }) | undefined>();
  const result = $derived(controller.result);
  const timed = $derived(result?.status === 'word' || result?.status === 'line');
  const cursorSheet = new CSSStyleSheet();
  cursorSheet.replaceSync('.aml-line { cursor: var(--lyrics-cursor, default); }');
  const nameOf = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id;

  // Converting the translations (Simplified ⇄ Traditional) needs a dictionary
  // that is loaded on first use. With the setting on it's fetched while the
  // browser is idle, usually before the first lyrics arrive. Lyrics that come
  // sooner are shown as sent and converted once it's there; if it can't be
  // loaded at all (offline before it was ever used) they stay as sent, and it's
  // tried again when the browser is back online or the choice is made again.
  const initial = (s: Script) => (converter(s) ? 'ready' : 'idle');
  let dict = $state<Record<Script, 'idle' | 'ready' | 'failed'>>({ hant: initial('hant'), hans: initial('hans') });
  const script = $derived<Script | null>(settings.data.translation && settings.data.chinese !== 'sent' ? settings.data.chinese : null);
  const raw = $derived(timed ? (result!.lyrics ?? null) : null);
  const convert = $derived(script != null && dict[script] === 'ready' && hasChineseTranslation(raw));
  const retry = (keep: Script | null) => {
    for (const s of ['hant', 'hans'] as const) if (s !== keep && dict[s] === 'failed') dict[s] = 'idle';
  };
  // A failed dictionary is let go once another choice is made, so making it again retries it.
  $effect(() => {
    const keep = script;
    untrack(() => retry(keep));
  });
  // Back online: retry, the current choice included.
  $effect(() => {
    const online = () => retry(null);
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  });
  $effect(() => {
    const to = script;
    if (!to || dict[to] !== 'idle') return;
    const load = () =>
      loadConverter(to).then(
        () => (dict[to] = 'ready'),
        () => (dict[to] = 'failed'),
      );
    // Needed right now, or only soon.
    if (hasChineseTranslation(raw)) void load();
    else if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(load, { timeout: 4000 });
      return () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(load, 1500);
      return () => clearTimeout(id);
    }
  });

  // New lyrics: hand them to <am-lyrics> and put its clock where Spotify is.
  // Only new lyrics (or a change in how they're shown) may re-run this:
  // assigning `lyrics` rebuilds the layout and snaps every line into place,
  // which would cut off the lines' spring motion on every seek or poll. The
  // position is read untracked for that reason.
  $effect(() => {
    if (!el || !timed) return;
    const lyrics = convert && raw != null && script ? withConvertedTranslations(raw, script, converter(script)!) : raw;
    const target = el;
    untrack(() => {
      target.lyrics = lyrics;
      target.syncTime(player.position() / 1000, player.anchor.playing);
    });
  });

  // Every time the position sample changes (poll, seek, play/pause), re-sync its clock.
  $effect(() => {
    const a = player.anchor;
    if (el && timed) el.syncTime(player.position() / 1000, a.playing);
  });

  // The lines set `cursor: default` inside the shadow root, which beats a
  // `cursor: none` inherited from the idle screen. A custom property does cross
  // the shadow boundary, so the lines read their cursor from --lyrics-cursor
  // (NowPlaying sets it while idle). Adopted sheets cascade after the
  // element's own <style>s, so this wins at equal specificity.
  $effect(() => {
    const root = el?.shadowRoot;
    if (!root || root.adoptedStyleSheets.includes(cursorSheet)) return;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, cursorSheet];
  });

  // Tapping a line seeks Spotify there.
  $effect(() => {
    if (!el) return;
    const onLine = (e: Event) => {
      const time = (e as CustomEvent<{ time: number }>).detail?.time;
      if (typeof time === 'number') player.seek(time * 1000);
    };
    el.addEventListener('lineclick', onLine);
    return () => el?.removeEventListener('lineclick', onLine);
  });
</script>

{#if timed}
  {#key result}
    <am-lyrics bind:this={el} class="am" no-translation={settings.data.translation ? undefined : ''}></am-lyrics>
  {/key}
{:else if result?.status === 'plain'}
  <div class="plain" in:rise={{ y: 16 }}>
    <p class="badge">Not synced · {nameOf(result.source)}</p>
    {#each (result.text ?? '').split('\n') as line, i (i)}
      <p class:gap={!line.trim()}>{line}</p>
    {/each}
  </div>
{:else}
  <div class="status" aria-live="polite">
    {#if controller.phase === 'loading'}
      <div class="dots" aria-hidden="true" in:fade={{ duration: 400 }}><span></span><span></span><span></span></div>
      <p class="sr-only">Looking for lyrics</p>
    {:else if result?.status === 'instrumental'}
      <div class="note" in:rise><Icon name="note" size={44} weight={1.6} /></div>
      <p in:rise={{ delay: 50 }}>Instrumental</p>
    {:else if controller.phase === 'done'}
      <p in:rise>No lyrics found</p>
      <div class="retry" in:rise={{ delay: 60 }}><Button onclick={() => controller.retry(track)}>Search Again</Button></div>
    {/if}
  </div>
{/if}

<style>
  .am {
    position: absolute;
    inset: 0;
    height: 100%;
    --am-lyrics-font-size: var(--lyric-size, 34px);
    --am-lyrics-max-line-width: 15em;
  }
  /* Desktop: the lyrics size themselves from the pane (34 px × height / 632, about
     58 px in a 1061 × 1080 pane, as Apple Music sets them full screen), with the
     active line's top 29 % down and the phone's margins. */
  @media (min-width: 820px) and (orientation: landscape) {
    .am {
      --am-lyrics-font-size: initial;
      --am-lyrics-anchor: 29%;
    }
  }

  .plain {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    padding: 12px var(--gutter, 28px) 40vh;
    font-size: clamp(22px, 2.2vw, 32px);
    font-weight: 640;
    line-height: 1.3;
    color: rgb(255 255 255 / 0.85);
    mix-blend-mode: plus-lighter;
    mask-image: linear-gradient(transparent, #000 6%, #000 80%, transparent);
  }
  .plain p {
    margin: 0 0 0.45em;
  }
  .plain p.gap {
    height: 0.6em;
  }
  .plain .badge {
    font-size: 13px;
    font-weight: 600;
    color: rgb(255 255 255 / 0.45);
    letter-spacing: 0.02em;
    text-transform: uppercase;
    margin-bottom: 1.2em;
  }

  .status {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: rgb(255 255 255 / 0.6);
    mix-blend-mode: plus-lighter;
    text-align: center;
  }
  .status p {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
  .status .note {
    margin-bottom: 6px;
    opacity: 0.8;
  }
  .retry {
    margin-top: 12px;
  }
  .dots {
    display: flex;
    gap: 10px;
  }
  .dots span {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.5);
    animation: breathe 1.4s ease-in-out infinite;
  }
  .dots span:nth-child(2) {
    animation-delay: 0.2s;
  }
  .dots span:nth-child(3) {
    animation-delay: 0.4s;
  }
  @keyframes breathe {
    50% {
      transform: scale(1.35);
      background: rgb(255 255 255 / 0.9);
    }
  }
</style>
