<script lang="ts">
  import { onMount } from 'svelte';
  import type { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import type { Result, Status, Track } from '../lib/lyrics/types.ts';
  import { panelIn, panelOut, rise } from '../lib/motion.ts';
  import { hasTranslation } from '../lib/lyrics/traditional.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';
  import Button from './ui/Button.svelte';
  import LineButton from './ui/LineButton.svelte';

  // Where the lyrics come from, shown in the lyrics' own place and manner:
  // each source a line, the one in use lit like the line being sung.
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
  const found = (s: Status | undefined) => s === 'word' || s === 'line' || s === 'plain' || s === 'instrumental';
  // A source's lyrics are only known once fetched: for the rest (cancelled once an earlier one
  // was accepted, or all but the shown one when the song opened from the cache), say whether it can translate.
  const translated = (r: Result | undefined) => !!r && found(r.status) && hasTranslation(r.lyrics);

  let scroller = $state<HTMLElement>();
  onMount(() => {
    // Bring the source in use near the top, as the lyrics keep the sung line there.
    const current = scroller?.querySelector<HTMLElement>('[aria-current="true"]');
    if (current && scroller) scroller.scrollTop = Math.max(0, current.offsetTop - scroller.clientHeight * 0.25);
  });

  function use(id: string) {
    controller.retry(track, id);
    onclose();
  }
</script>

<section class="panel" aria-label="Lyrics source" in:panelIn out:panelOut>
  <div class="panel-scroll" bind:this={scroller}>
    <p class="panel-title" aria-live="polite">
      {#if controller.phase === 'loading'}
        Searching · {controller.progress.length} of {enabled.length}
      {:else if result && result.source}
        {LABEL[result.status]} lyrics{result.attribution ? ` · by ${result.attribution}` : ''}
      {:else}
        No lyrics found
      {/if}
    </p>

    <ul>
      {#each enabled as p, i (p.id)}
        {@const current = result?.source === p.id}
        {@const a = attemptOf(p.id) ?? (current && result ? result : undefined)}
        {@const waiting = !a && controller.phase === 'loading'}
        <li in:rise={{ delay: 40 + i * 28, y: 14 }}>
          <LineButton label={p.name} lit={current} stacked aria-current={current} onclick={() => use(p.id)}>
            {#snippet detail()}
              <span class="status" class:good={found(a?.status)} class:waiting>
                {#if a}{LABEL[a.status]}{#if translated(a)}{' · With translations'}{/if}
                {:else if waiting}Searching…
                {:else}Not needed{#if p.translations}{' · Can have translations'}{/if}{/if}
              </span>
            {/snippet}
          </LineButton>
        </li>
      {/each}
    </ul>

    <div class="actions" in:rise={{ delay: 60 + enabled.length * 28 }}>
      <Button onclick={() => (controller.retry(track), onclose())}>
        <Icon name="refresh" size={16} weight={2.2} /> Search Again
      </Button>
    </div>
    <p class="panel-note">Choosing a source remembers it for this song.{result?.source ? ` Now showing ${nameOf(result.source)}.` : ''}</p>
  </div>
</section>

<style>
  ul {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  .status {
    display: block;
    margin-top: 3px;
    font-size: 14px;
    font-weight: 600;
    color: rgb(255 255 255 / 0.32);
    mix-blend-mode: plus-lighter;
  }
  .status.good {
    color: rgb(255 255 255 / 0.6);
  }
  .status.waiting {
    animation: breathe 1.6s ease-in-out infinite;
  }
  @keyframes breathe {
    50% {
      color: rgb(255 255 255 / 0.6);
    }
  }
  .actions {
    margin-top: 22px;
  }
</style>
