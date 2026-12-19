<script lang="ts" generics="T">
  import Button from './Button.svelte';

  // A row of capsules, one of which is chosen: a radio group in Apple Music's
  // manner, the chosen one lit. As a radio group should, it is one stop for Tab,
  // and the arrow keys (Home, End) move the choice within it.
  type Props = {
    /** The group's accessible name. */
    label: string;
    /** `lang` marks a label in another language, so it's read and drawn as one. */
    options: readonly { value: T; label: string; lang?: string }[];
    value: T;
    disabled?: boolean;
    /** Called after `value` changes, by click or key. */
    onchange?: (value: T) => void;
  };
  let { label, options, value = $bindable(), disabled = false, onchange }: Props = $props();

  let group = $state<HTMLElement>();
  const chosen = $derived(options.findIndex((o) => o.value === value));

  function choose(i: number) {
    value = options[i].value;
    onchange?.(value);
  }

  function onkeydown(e: KeyboardEvent) {
    const n = options.length;
    const at = Math.max(0, chosen);
    let to: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (at + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (at - 1 + n) % n;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    else return;
    e.preventDefault();
    choose(to);
    group?.querySelectorAll<HTMLElement>('[role="radio"]')[to]?.focus();
  }
</script>

<!-- svelte-ignore a11y_interactive_supports_focus (the radios inside take focus, one at a time) -->
<div class="choices" role="radiogroup" aria-label={label} bind:this={group} {onkeydown}>
  {#each options as o, i (o.label)}
    <Button
      role="radio"
      lang={o.lang}
      aria-checked={i === chosen}
      tabindex={i === Math.max(0, chosen) ? 0 : -1}
      {disabled}
      onclick={() => choose(i)}
    >
      {o.label}
    </Button>
  {/each}
</div>

<style>
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    /* Spaced like .panel-note, the text that usually follows it. */
    margin-top: 10px;
  }
  /* Three choices still share a row on a phone; two keep their full width. */
  .choices > :global(.button) {
    flex: 1 1 0;
    min-width: 96px;
    max-width: 132px;
  }
</style>
