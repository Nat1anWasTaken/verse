<script lang="ts">
  import { reducedMotion } from '../../lib/motion.ts';

  // A line that fits stays still; one that doesn't scrolls by, as the title
  // does on Apple Music's Now Playing: wait, glide one full length, wait again.
  let { text, class: cls = '' }: { text: string; class?: string } = $props();

  const GAP = 48;
  const HOLD = 3000;
  const SPEED = 32; // px/s

  let box = $state<HTMLElement>();
  let inner = $state<HTMLElement>();
  let track = $state<HTMLElement>();
  let overflow = $state(0);
  const still = reducedMotion();

  $effect(() => {
    void text;
    if (!box || !inner) return;
    const measure = () => {
      overflow = inner!.scrollWidth > box!.clientWidth + 1 ? inner!.scrollWidth : 0;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  });

  $effect(() => {
    if (!track || !overflow || still) return;
    const shift = overflow + GAP;
    const moving = (shift / SPEED) * 1000;
    const total = HOLD + moving;
    const anim = track.animate(
      [
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: HOLD / total, easing: 'ease-in-out' },
        { transform: `translateX(${-shift}px)`, offset: 1 },
      ],
      { duration: total, iterations: Infinity },
    );
    return () => anim.cancel();
  });
</script>

<span class="marquee {cls}" class:scrolling={overflow > 0 && !still} bind:this={box} title={text}>
  <span class="track" bind:this={track}>
    <span bind:this={inner}>{text}</span>
    {#if overflow > 0 && !still}<span aria-hidden="true" style:padding-left="{GAP}px">{text}</span>{/if}
  </span>
</span>

<style>
  .marquee {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .track {
    display: inline;
  }
  .scrolling .track {
    display: inline-flex;
  }
  .scrolling {
    text-overflow: clip;
    margin-inline: -10px;
    padding-inline: 10px;
    mask-image: linear-gradient(90deg, transparent, #000 10px, #000 calc(100% - 18px), transparent);
  }
</style>
