<script lang="ts">
  import type { Player } from '../lib/spotify/player.svelte.ts';

  let { player }: { player: Player } = $props();

  let bar = $state<(HTMLElement & { duration: number; currentTime: number; playing: boolean }) | undefined>();

  // Re-sync the bar's own clock whenever the position sample or the track changes.
  $effect(() => {
    const a = player.anchor;
    const duration = player.durationMs;
    if (!bar) return;
    bar.duration = duration / 1000;
    bar.currentTime = player.position() / 1000;
    bar.playing = a.playing;
  });

  // Seek Spotify instead of a media element.
  $effect(() => {
    if (!bar) return;
    const onSeek = (e: Event) => {
      e.preventDefault();
      player.seek((e as CustomEvent<{ time: number }>).detail.time * 1000);
    };
    bar.addEventListener('seek', onSeek);
    return () => bar?.removeEventListener('seek', onSeek);
  });
</script>

<div class="wrap">
  <am-progress bind:this={bar} class="bar" seek-on-tap></am-progress>
  <div class="buttons">
    <am-icon-button icon="backward" label="Previous" role="none" onclick={() => player.previous()}></am-icon-button>
    <am-icon-button icon={player.anchor.playing ? 'pause' : 'play'} label={player.anchor.playing ? 'Pause' : 'Play'} role="none" onclick={() => player.toggle()}
    ></am-icon-button>
    <am-icon-button icon="forward" label="Next" role="none" onclick={() => player.next()}></am-icon-button>
  </div>
</div>

<style>
  /* Lengths are the phone's pt in --am-unit (1px on the phone), which also sizes the bar and the buttons. */
  .wrap {
    display: grid;
    gap: var(--controls-gap, 6px);
  }
  .bar {
    width: 100%;
  }
  .buttons {
    display: flex;
    justify-content: center;
    align-items: center;
    /* The phone puts forward/backward 107.9 pt either side of play/pause (61.6 pt buttons). */
    gap: var(--transport-gap, min(12vw, calc(46.3 * var(--am-unit, 1px))));
    /* The phone leaves ~88 pt between the bar and the buttons' centres. */
    padding-top: var(--transport-top, clamp(6px, 2.6dvh, calc(22 * var(--am-unit, 1px))));
  }
</style>
