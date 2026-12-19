<script lang="ts" generics="T extends string">
  // UISegmentedControl: the selected segment's thumb slides across with a spring.
  let { options, value, label, onchange }: { options: { value: T; label: string }[]; value: T; label: string; onchange: (v: T) => void } = $props();

  const name = `seg-${Math.random().toString(36).slice(2)}`;
  const index = $derived(Math.max(0, options.findIndex((o) => o.value === value)));
</script>

<div class="seg" role="radiogroup" aria-label={label} style:--n={options.length} style:--i={index}>
  <span class="thumb" aria-hidden="true"></span>
  {#each options as o (o.value)}
    <label class:on={o.value === value}>
      <input type="radio" {name} value={o.value} checked={o.value === value} onchange={() => onchange(o.value)} />
      <span>{o.label}</span>
    </label>
  {/each}
</div>

<style>
  .seg {
    position: relative;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    padding: 2px;
    border-radius: 9px;
    background: var(--fill-3);
    -webkit-user-select: none;
    user-select: none;
  }
  .thumb {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: 2px;
    width: calc((100% - 4px) / var(--n));
    border-radius: 7px;
    background: #636366;
    box-shadow:
      0 3px 8px rgb(0 0 0 / 0.12),
      0 3px 1px rgb(0 0 0 / 0.04);
    transform: translateX(calc(100% * var(--i)));
    transition: transform var(--spring-bouncy-ms) var(--spring-bouncy);
  }
  label {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 28px;
    padding: 0 10px;
    font-size: 13px;
    font-weight: 500;
    text-align: center;
    cursor: pointer;
    transition: transform 0.2s ease;
  }
  label.on {
    font-weight: 600;
  }
  label:active:not(.on) {
    transform: scale(0.95);
    opacity: 0.7;
  }
  label:has(input:focus-visible) {
    outline: 2px solid rgb(255 255 255 / 0.75);
    outline-offset: -2px;
    border-radius: 7px;
  }
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
</style>
