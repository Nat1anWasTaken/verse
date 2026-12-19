<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { CUTOUTS, type IconName } from '../Icon.svelte';

  // The round, translucent button beside the song title (lyrics source,
  // settings) and on each lyric source in Settings. Lit while `pressed`.
  // Its size follows --icon-button-size (30px), so a parent can set it on any
  // ancestor; the icon (`size` px at 30px) grows and shrinks with it. (The transport buttons are <am-icon-button>, from synced-lyrics.)
  type Props = Omit<HTMLButtonAttributes, 'class' | 'children'> & {
    icon: IconName;
    /** The accessible name: an icon alone has none. */
    label: string;
    size?: number;
    weight?: number;
    /** aria-pressed: a toggle that is on. Leave out for a plain button. */
    pressed?: boolean;
    /** aria-expanded: for a button that shows and hides something. */
    expanded?: boolean;
  };
  let { icon, label, size = 17, weight, pressed, expanded, type = 'button', ...rest }: Props = $props();

  // A pressed button with a solid icon (see CUTOUTS) draws no icon: it cuts the
  // icon's shape out of its own lit background instead, so the backdrop shows
  // through it, as on Apple Music's lyrics button.
  const cutout = $derived.by(() => {
    const d = pressed ? CUTOUTS[icon] : undefined;
    if (!d) return undefined;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${d}"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  });
</script>

<button
  class={['icon-button press', { cutout }]}
  style:--cutout={cutout}
  style:--glyph={size / 30}
  {type}
  aria-label={label}
  aria-pressed={pressed}
  aria-expanded={expanded}
  {...rest}
>
  {#if !cutout}<span class="glyph"><Icon name={icon} {size} {weight} /></span>{/if}
</button>

<style>
  .icon-button {
    --cutout-size: calc(var(--icon-button-size, 30px) * var(--glyph));
    flex: none;
    width: var(--icon-button-size, 30px);
    height: var(--icon-button-size, 30px);
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--glass);
    color: #fff;
    cursor: pointer;
    mix-blend-mode: plus-lighter;
  }
  .glyph {
    display: grid;
  }
  .glyph :global(svg) {
    width: var(--cutout-size);
    height: var(--cutout-size);
  }
  .icon-button:hover {
    background: var(--glass-strong);
  }
  .icon-button:active:not(:disabled) {
    background: rgb(255 255 255 / 0.32);
    transform: scale(0.86);
  }
  .icon-button[aria-expanded='true'] {
    background: rgb(255 255 255 / 0.3);
  }
  .icon-button[aria-pressed='true'] {
    background: rgb(255 255 255 / 0.92);
    color: rgb(0 0 0 / 0.82);
    mix-blend-mode: normal;
  }
  /* Two mask layers: the icon, and the whole button. Excluding one from the
     other leaves the button everywhere but the icon. */
  .icon-button.cutout {
    -webkit-mask:
      var(--cutout) center / var(--cutout-size) no-repeat,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask:
      var(--cutout) center / var(--cutout-size) no-repeat,
      linear-gradient(#000 0 0);
    mask-composite: exclude;
  }
</style>
