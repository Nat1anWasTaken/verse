<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  // A capsule button, Apple Music's text button.
  //   glass    translucent white, added onto the album-art background (default)
  //   danger   glass with a warm tint, for Log Out and the like
  //   primary  solid white and full width: the one call to action on a screen
  // A glass button is lit (white, dark text) while aria-pressed or aria-checked
  // is true, as Apple Music's toggles are; ChoiceGroup relies on this.
  //
  // `class` isn't accepted: a parent's scoped styles wouldn't reach this element
  // anyway. Place the button with a wrapper element, which can also carry
  // transitions (in:rise and such only work on elements, not components).
  type Props = Omit<HTMLButtonAttributes, 'class' | 'children'> & {
    variant?: 'glass' | 'danger' | 'primary';
    children: Snippet;
  };
  let { variant = 'glass', type = 'button', children, ...rest }: Props = $props();
</script>

<button class="button press {variant}" {type} {...rest}>{@render children()}</button>

<style>
  .button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    /* A group of buttons (ChoiceGroup) can ask them all to be at least this wide. */
    min-width: var(--button-min-width, auto);
    min-height: 36px;
    padding: 0 16px;
    border: 0;
    border-radius: 10px;
    background: var(--glass);
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    mix-blend-mode: plus-lighter;
  }
  .button:hover {
    background: var(--glass-strong);
  }
  .button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .danger {
    color: #ffb1a8;
  }
  /* Lit. After :hover, so a lit button stays lit under the pointer. */
  .button[aria-pressed='true'],
  .button[aria-checked='true'] {
    background: rgb(255 255 255 / 0.92);
    color: rgb(0 0 0 / 0.82);
    mix-blend-mode: normal;
  }

  .primary {
    display: flex;
    gap: 8px;
    width: 100%;
    min-height: 50px;
    padding: 0 20px;
    border-radius: 14px;
    background: #fff;
    color: #000;
    font-size: 17px;
    mix-blend-mode: normal;
  }
  .primary:hover {
    background: #fff;
  }
  .primary:active:not(:disabled) {
    transform: scale(0.96);
  }
  .primary:disabled {
    opacity: 0.7;
  }
</style>
