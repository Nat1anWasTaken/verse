<script lang="ts">
  import type { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import type { Status, Track } from '../lib/lyrics/types.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';

  let { controller, track, onclose }: { controller: LyricsController; track: Track; onclose: () => void } = $props();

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

  function use(id: string) {
    controller.retry(track, id);
    onclose();
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />
<button class="scrim" aria-label="Close" onclick={onclose}></button>
<div class="menu" role="dialog" aria-label="Lyrics source">
  <header>
    <div>
      <strong>Lyrics</strong>
      <span>
        {#if controller.phase === 'loading'}
          Searching… {controller.progress.length}/{enabled.length}
        {:else if result && result.source}
          {nameOf(result.source)} · {LABEL[result.status]}{result.attribution ? ` · by ${result.attribution}` : ''}
        {:else}
          Nothing found
        {/if}
      </span>
    </div>
    <button class="icon" aria-label="Search again" title="Search again" onclick={() => (controller.retry(track), onclose())}><Icon name="refresh" /></button>
  </header>
  <ul>
    {#each enabled as p (p.id)}
      {@const a = attemptOf(p.id)}
      <li>
        <button onclick={() => use(p.id)} class:current={result?.source === p.id}>
          <span class="name">{p.name}</span>
          <small>{a ? LABEL[a.status] : controller.phase === 'loading' ? '…' : 'Not needed'}</small>
        </button>
      </li>
    {/each}
  </ul>
  <p class="foot">Choosing a source remembers it for this song.</p>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    border: 0;
    background: transparent;
    z-index: 10;
  }
  .menu {
    position: absolute;
    z-index: 11;
    top: calc(env(safe-area-inset-top) + 72px);
    right: 16px;
    width: min(320px, calc(100vw - 32px));
    max-height: 70vh;
    overflow: auto;
    border-radius: 18px;
    background: rgb(30 30 30 / 0.72);
    backdrop-filter: blur(30px) saturate(1.6);
    -webkit-backdrop-filter: blur(30px) saturate(1.6);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.4);
    padding: 6px;
  }
  @media (min-width: 820px) and (orientation: landscape) {
    .menu {
      top: auto;
      right: auto;
      left: clamp(24px, 5vw, 96px);
      bottom: 24px;
    }
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 10px 8px;
  }
  header div {
    flex: 1;
    display: grid;
    gap: 2px;
  }
  header span {
    font-size: 13px;
    color: var(--fg-2);
  }
  .icon {
    border: 0;
    background: var(--glass);
    border-radius: 50%;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li button {
    width: 100%;
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 10px;
    border: 0;
    border-radius: 10px;
    background: none;
    cursor: pointer;
    text-align: left;
  }
  li button:hover,
  li button.current {
    background: var(--glass);
  }
  .name {
    flex: 1;
  }
  small {
    color: var(--fg-3);
    font-size: 12px;
  }
  .foot {
    margin: 4px 10px 8px;
    font-size: 12px;
    color: var(--fg-3);
  }
</style>
