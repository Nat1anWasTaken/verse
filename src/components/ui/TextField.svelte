<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  // A labelled text field.
  //   glass  translucent, added onto the album-art background (Settings; default)
  //   inset  a dark well with a hairline edge, for the login screen
  // Bind `value`, or pass `value` and `oninput` to handle input yourself.
  type Props = Omit<HTMLInputAttributes, 'class' | 'value' | 'type'> & {
    label: string;
    value?: string;
    /** A line of help under the field. */
    help?: string;
    /** Monospaced, for IDs, tokens and cookies. */
    mono?: boolean;
    /** Hidden as typed. */
    secret?: boolean;
    variant?: 'glass' | 'inset';
  };
  let { label, value = $bindable(''), help, mono = false, secret = false, variant = 'glass', ...rest }: Props = $props();
</script>

<label class="field {variant}">
  <span class="label">{label}</span>
  <input class="input" class:mono type={secret ? 'password' : 'text'} autocomplete="off" spellcheck="false" bind:value {...rest} />
  {#if help}<small>{help}</small>{/if}
</label>

<style>
  .field {
    display: grid;
  }
  .input {
    width: 100%;
    border: 0;
    color: #fff;
    font-size: 16px;
  }
  .mono {
    font-family: var(--font-mono);
  }

  /* ── glass ── */
  .glass {
    gap: 6px;
    max-width: 30em;
  }
  .glass .label {
    font-size: 13px;
    font-weight: 700;
    color: rgb(255 255 255 / 0.55);
    mix-blend-mode: plus-lighter;
  }
  .glass .input {
    padding: 11px 14px;
    border-radius: 12px;
    background: rgb(255 255 255 / 0.1);
    mix-blend-mode: plus-lighter;
    transition:
      background-color 0.2s ease,
      box-shadow 0.2s ease;
  }
  .glass .input.mono {
    font-size: 15px;
  }
  .glass .input::placeholder {
    color: rgb(255 255 255 / 0.38);
    font-family: var(--font);
  }
  .glass .input:focus {
    background: rgb(255 255 255 / 0.16);
  }
  .glass .input:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px rgb(255 255 255 / 0.4);
  }
  .glass small {
    font-size: 13px;
    line-height: 1.4;
    color: rgb(255 255 255 / 0.4);
    mix-blend-mode: plus-lighter;
  }

  /* ── inset ── */
  .inset {
    gap: 7px;
  }
  .inset .label {
    margin-left: 4px;
    font-size: 13px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    color: rgb(255 255 255 / 0.55);
  }
  .inset .input {
    padding: 13px 14px;
    border-radius: 12px;
    background: rgb(0 0 0 / 0.28);
    outline: none;
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.12);
    transition: box-shadow 0.2s ease;
  }
  .inset .input:focus {
    box-shadow:
      inset 0 0 0 0.5px rgb(255 255 255 / 0.12),
      0 0 0 3px rgb(255 255 255 / 0.25);
  }
  .inset .input::placeholder {
    color: rgb(255 255 255 / 0.3);
  }
  .inset small {
    margin-left: 4px;
    font-size: 13px;
    color: rgb(255 255 255 / 0.5);
  }
</style>
