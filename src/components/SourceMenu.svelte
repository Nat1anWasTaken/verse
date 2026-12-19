<script lang="ts">
  import { onMount } from 'svelte';
  import type { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import type { Status, Track } from '../lib/lyrics/types.ts';
  import { popover } from '../lib/motion.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';
  import Spinner from './ui/Spinner.svelte';

  // A context menu, as iOS shows one from a button: it grows out of the
  // button with a spring, and shrinks back into it.
  let { controller, track, anchor, onclose }: { controller: LyricsController; track: Track; anchor?: HTMLElement; onclose: () => void } = $props();

  const LABEL: Record<Status, string> = {
    word: 'Word-synced',
    line: 'Line-synced',
    plain: 'Not synced',
    instrumental: 'Instrumental',
    no_match: 'No match',
    unavailable: 'Not available',
    auth_required: 'Needs setup',
    rate_limited: 'Rate limited',
    transport_error: 'Unreachable',
    parse_error: 'Unreadable',
  };
  const result = $derived(controller.result);
  const attemptOf = (id: string) => controller.attempts.find((a) => a.source === id);
  const nameOf = (id: string) => PROVIDERS.find((p) => p.id === id)?.name ?? id;
  const enabled = $derived(settings.providers);
  const found = (s: Status | undefined) => s === 'word' || s === 'line' || s === 'plain' || s === 'instrumental';

  let menu = $state<HTMLElement>();
  let place = $state('');
  let origin = $state('top right');

  onMount(() => {
    position();
    (menu?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu?.querySelector<HTMLElement>('[role^="menuitem"]'))?.focus({ preventScroll: true });
  });

  function position() {
    if (!anchor || !menu) return;
    const r = anchor.getBoundingClientRect();
    const vw = innerWidth;
    const vh = innerHeight;
    const w = Math.min(280, vw - 24);
    const h = Math.min(menu.scrollHeight, vh * 0.75);
    const gap = 8;
    const below = r.bottom + gap + h <= vh - 12 || r.top < vh / 2;
    const alignRight = r.left + r.width / 2 > vw / 2;
    const left = alignRight ? Math.max(12, r.right - w) : Math.min(vw - w - 12, r.left);
    const top = below ? Math.min(r.bottom + gap, vh - h - 12) : Math.max(12, r.top - gap - h);
    place = `left: ${left}px; top: ${top}px; width: ${w}px; max-height: ${vh * 0.75}px`;
    origin = `${below ? 'top' : 'bottom'} ${alignRight ? 'right' : 'left'}`;
  }

  function use(id: string) {
    controller.retry(track, id);
    onclose();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onclose();
      anchor?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
    next?.focus();
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} onresize={position} />
<button class="scrim" aria-label="Close menu" tabindex="-1" onclick={onclose}></button>
<div class="menu" role="menu" aria-label="Lyrics source" bind:this={menu} style={place} style:transform-origin={origin} in:popover out:popover={{ out: true }}>
  <div class="title" aria-live="polite">
    {#if controller.phase === 'loading'}
      <Spinner size={13} />
      <span>Searching {controller.progress.length} of {enabled.length}…</span>
    {:else if result && result.source}
      <span>{nameOf(result.source)} · {LABEL[result.status]}{result.attribution ? ` · by ${result.attribution}` : ''}</span>
    {:else}
      <span>No lyrics found</span>
    {/if}
  </div>

  <div class="section">
    {#each enabled as p (p.id)}
      {@const a = attemptOf(p.id)}
      {@const current = result?.source === p.id}
      <button class="item" role="menuitemradio" aria-checked={current} onclick={() => use(p.id)}>
        <span class="check">{#if current}<Icon name="check" size={15} weight={2.6} />{/if}</span>
        <span class="text">
          <span class="name">{p.name}</span>
          <small class:good={found(a?.status)}>
            {#if a}{LABEL[a.status]}{:else if controller.phase === 'loading'}Searching…{:else}Not needed{/if}
          </small>
        </span>
      </button>
    {/each}
  </div>

  <div class="section">
    <button class="item" role="menuitem" onclick={() => (controller.retry(track), onclose())}>
      <span class="check"></span>
      <span class="text"><span class="name">Search Again</span></span>
      <span class="icon"><Icon name="refresh" size={18} /></span>
    </button>
  </div>
  <p class="foot">Choosing a source remembers it for this song.</p>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 10;
    border: 0;
    background: transparent;
    cursor: default;
  }
  .menu {
    position: fixed;
    z-index: 11;
    overflow: auto;
    overscroll-behavior: contain;
    border-radius: 14px;
    background: var(--material);
    backdrop-filter: var(--material-blur);
    -webkit-backdrop-filter: var(--material-blur);
    box-shadow:
      0 0 0 0.5px rgb(255 255 255 / 0.1) inset,
      0 18px 50px rgb(0 0 0 / 0.38);
    scrollbar-width: none;
  }
  .title {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 11px 16px 9px;
    font-size: 13px;
    line-height: 1.3;
    color: var(--fg-2);
    text-align: center;
  }
  .section {
    border-top: 0.5px solid var(--separator);
  }
  .section + .section {
    border-top: 8px solid rgb(0 0 0 / 0.16);
  }
  .item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    padding: 7px 16px 7px 6px;
    border: 0;
    background: transparent;
    color: var(--fg);
    text-align: left;
    cursor: pointer;
    outline: none;
  }
  .item + .item {
    box-shadow: 0 -0.5px 0 var(--separator);
  }
  .item:hover,
  .item:focus-visible {
    background: rgb(255 255 255 / 0.08);
  }
  .item:active {
    background: rgb(255 255 255 / 0.16);
  }
  .check {
    flex: none;
    width: 26px;
    display: grid;
    place-items: center;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  .name {
    font-size: 17px;
    line-height: 1.25;
  }
  small {
    font-size: 13px;
    line-height: 1.3;
    color: var(--fg-2);
  }
  small.good {
    color: var(--fg);
    opacity: 0.75;
  }
  .icon {
    display: grid;
  }
  .foot {
    margin: 0;
    padding: 9px 16px 11px;
    border-top: 0.5px solid var(--separator);
    font-size: 12px;
    line-height: 1.35;
    color: var(--fg-3);
  }
</style>
