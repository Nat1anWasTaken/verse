<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  // A button written like a lyric line, for the panels that take the lyrics'
  // place: a big bold line in white, lit when it's "on" (the source in use, a
  // source that's turned on), dimmed when not, added onto the moving background.
  // `detail` follows the line: beside it, or under it when `stacked`.
  // Give it its role and state through the usual attributes
  // (role="switch" aria-checked, aria-current…).
  type Props = Omit<HTMLButtonAttributes, 'class' | 'children'> & {
    label: string;
    lit?: boolean;
    /** Raised under the finger, while being dragged. */
    lifted?: boolean;
    stacked?: boolean;
    detail?: Snippet;
  };
  let { label, lit = false, lifted = false, stacked = false, detail, type = 'button', ...rest }: Props = $props();
</script>

<button class="line-button" class:stacked {type} {...rest}>
  <span class="line" class:lit class:lifted>{label}</span>
  {@render detail?.()}
</button>

<style>
  .line-button {
    flex: 1;
    width: 100%;
    min-width: 0;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    column-gap: 10px;
    padding: 8px 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .stacked {
    display: block;
    padding: 10px 0 9px;
  }

  .line {
    --line-size: 26px;
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-display);
    font-size: var(--line-size);
    font-weight: 700;
    line-height: 1.18;
    letter-spacing: -0.012em;
    color: rgb(255 255 255 / 0.3);
    mix-blend-mode: plus-lighter;
    transform-origin: 0 50%;
    transition:
      color 0.45s ease,
      transform var(--spring-bouncy-ms) var(--spring-bouncy),
      filter 0.45s ease;
  }
  .lit {
    color: rgb(255 255 255 / 0.96);
  }
  .line-button:hover .line:not(.lit) {
    color: rgb(255 255 255 / 0.5);
  }
  .line-button:active .line {
    transform: scale(0.97);
    transition-duration: 0.12s;
  }
  .lifted {
    transform: scale(1.04);
  }
  /* Keyboard focus underlines the line instead of drawing a ring round it. */
  .line-button:focus-visible {
    outline: none;
  }
  .line-button:focus-visible .line {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 5px;
  }
  .line-button:focus-visible .line:not(.lit) {
    color: rgb(255 255 255 / 0.7);
  }

  @media (min-width: 820px) and (orientation: landscape) {
    .line {
      --line-size: clamp(28px, 2.3vw, 40px);
    }
  }
</style>
