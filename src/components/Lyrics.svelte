<script lang="ts">
  import type { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import type { Track } from '../lib/lyrics/types.ts';
  import type { Player } from '../lib/spotify/player.svelte.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import { untrack } from 'svelte';
  import { fade, rise } from '../lib/motion.ts';
  import Icon from './Icon.svelte';

  let { player, controller, track }: { player: Player; controller: LyricsController; track: Track } = $props();

  let el = $state<(HTMLElement & { lyrics: unknown; syncTime(t: number, playing?: boolean): void }) | undefined>();
  const result = $derived(controller.result);
  const timed = $derived(result?.status === 'word' || result?.status === 'line');
  const nameOf = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id;

  // New lyrics: hand them to <am-lyrics> and put its clock where Spotify is.
  // Only new lyrics may re-run this: assigning `lyrics` rebuilds the layout and
  // snaps every line into place, which would cut off the lines' spring motion
  // on every seek or poll. The position is read untracked for that reason.
  $effect(() => {
    if (!el || !timed) return;
    const lyrics = result!.lyrics ?? null;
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
      <button class="capsule press" in:rise={{ delay: 60 }} onclick={() => controller.retry(track)}>Search Again</button>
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
  @media (min-width: 820px) and (orientation: landscape) {
    .am {
      --am-lyrics-font-size: clamp(30px, 2.6vw, 46px);
      --am-lyrics-anchor: min(3.2em, 28%);
      --am-lyrics-padding-inline: 0.4em;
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
  .status button {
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
