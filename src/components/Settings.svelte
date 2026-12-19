<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { flip } from 'svelte/animate';
  import { slide } from 'svelte/transition';
  import { clearCache } from '../lib/lyrics/cache.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import { panelIn, panelOut, reducedMotion, rise, springs } from '../lib/motion.ts';
  import { getClientId, setClientId } from '../lib/spotify/auth.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';

  // Settings, in the lyrics' place and in their manner: each lyric source is
  // a line, lit while it's on and dimmed while it's off. Tap a line to switch
  // it, drag it by ≡ to reorder, open ••• for what it is and what it needs.
  let { onclose, onlogout, onchange }: { onclose?: () => void; onlogout: () => void; onchange: () => void } = $props();

  let openId = $state<string | null>(null);
  let cleared = $state(false);
  let clientId = $state(getClientId());
  const fromEnv = !!import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const startSignature = settings.signature;
  const startConfig = JSON.stringify(settings.data.config);
  let scroller = $state<HTMLElement>();

  const ordered = $derived(settings.data.order.map((id) => PROVIDERS.find((p) => p.id === id)!).filter(Boolean));
  const isOn = (id: string) => !settings.data.disabled.includes(id);
  const needsSetup = (id: string) => {
    const p = PROVIDERS.find((x) => x.id === id);
    return !!p?.isConfigured && !p.isConfigured(settings.configOf(id));
  };

  onMount(() => scroller?.focus({ preventScroll: true }));

  // Leaving settings (however it happens) applies what changed.
  onDestroy(() => {
    if (!fromEnv) setClientId(clientId);
    if (settings.signature !== startSignature || JSON.stringify(settings.data.config) !== startConfig) onchange();
  });

  async function clear() {
    await clearCache();
    cleared = true;
  }

  // ── Drag to reorder, by the ≡ handle ────────────────────────────────────
  let dragId = $state<string | null>(null);
  let dragY = $state(0);
  let grab: { pointer: number; y0: number; from: number; h: number } | null = null;

  function startDrag(e: PointerEvent, id: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    openId = null;
    const row = (e.currentTarget as HTMLElement).closest('li')!;
    grab = { pointer: e.pointerId, y0: e.clientY, from: settings.data.order.indexOf(id), h: row.offsetHeight };
    dragId = id;
    dragY = 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    navigator.vibrate?.(8);
  }

  function moveDrag(e: PointerEvent) {
    if (!grab || !dragId || e.pointerId !== grab.pointer) return;
    const dy = e.clientY - grab.y0;
    const last = settings.data.order.length - 1;
    const to = Math.max(0, Math.min(last, grab.from + Math.round(dy / grab.h)));
    const at = settings.data.order.indexOf(dragId);
    if (to !== at) settings.move(dragId, to - at);
    // Keep the line under the finger, wherever its slot now is.
    dragY = Math.max(-grab.from * grab.h - 12, Math.min((last - grab.from) * grab.h + 12, dy)) - (to - grab.from) * grab.h;
  }

  function endDrag(e: PointerEvent) {
    if (!grab || e.pointerId !== grab.pointer) return;
    grab = null;
    dragId = null;
    dragY = 0;
  }

  function keyMove(e: KeyboardEvent, id: string) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      settings.move(id, e.key === 'ArrowUp' ? -1 : 1);
    }
  }

  const flipMs = reducedMotion() ? 0 : springs.smooth.ms;
  const slideMs = reducedMotion() ? 0 : 320;
</script>

<section class="panel" aria-label="Settings" in:panelIn out:panelOut>
  <div class="panel-scroll" bind:this={scroller} tabindex="-1">
    {#if onclose}
      <div class="top"><button class="capsule press" onclick={onclose}>Done</button></div>
    {/if}

    <h2 class="panel-title">Lyric Sources</h2>
    <ol class="sources">
      {#each ordered as p, i (p.id)}
        {@const on = isOn(p.id)}
        {@const setup = on && needsSetup(p.id)}
        <li
          class:dragging={dragId === p.id}
          style:transform={dragId === p.id ? `translateY(${dragY}px)` : undefined}
          animate:flip={{ duration: dragId === p.id ? 0 : flipMs, easing: springs.smooth.ease }}
          in:rise={{ delay: 30 + i * 26, y: 14 }}
        >
          <div class="row">
            <button
              class="handle"
              aria-label="Reorder {p.name}"
              title="Drag to reorder"
              onpointerdown={(e) => startDrag(e, p.id)}
              onpointermove={moveDrag}
              onpointerup={endDrag}
              onpointercancel={endDrag}
              onkeydown={(e) => keyMove(e, p.id)}
            >
              <Icon name="grip" size={18} />
            </button>
            <button class="toggle" role="switch" aria-checked={on} onclick={() => settings.toggle(p.id)}>
              <span class="lyric-line" class:lit={on}>{p.name}</span>
              {#if !on}<span class="tag">Off</span>{:else if setup}<span class="tag warn">Needs setup</span>{/if}
            </button>
            <button
              class="glass-button more press"
              aria-label="About {p.name}"
              aria-expanded={openId === p.id}
              aria-pressed={openId === p.id}
              onclick={() => (openId = openId === p.id ? null : p.id)}
            >
              <Icon name={openId === p.id ? 'up' : 'more'} size={15} weight={2.4} />
            </button>
          </div>

          {#if openId === p.id}
            <div class="details" transition:slide={{ duration: slideMs, easing: springs.smooth.ease }}>
              {#if p.description}<p class="panel-note">{p.description}</p>{/if}
              {#each p.settings ?? [] as f (f.key)}
                <label class="field">
                  <span>{f.label}</span>
                  <input
                    class="glass-field"
                    class:mono={f.secret}
                    type={f.secret ? 'password' : 'text'}
                    value={settings.configOf(p.id)[f.key] ?? ''}
                    placeholder={f.placeholder ?? (f.label.includes('optional') ? 'Optional' : 'Required')}
                    autocomplete="off"
                    spellcheck="false"
                    oninput={(e) => settings.setConfig(p.id, f.key, e.currentTarget.value)}
                  />
                  {#if f.help}<small>{f.help}</small>{/if}
                </label>
              {/each}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    <p class="panel-note">Tried from the top. Tap a source to turn it on or off; drag <Icon name="grip" size={12} /> to reorder.</p>

    <section class="group" in:rise={{ delay: 300 }}>
      <h2 class="panel-title">Stop Searching At</h2>
      <div class="choices" role="radiogroup" aria-label="Stop searching at">
        {#each [{ v: 'word', label: 'Word-synced' }, { v: 'line', label: 'Any synced' }] as const as o (o.v)}
          <button
            class="capsule choice press"
            role="radio"
            aria-checked={settings.data.preferred === o.v}
            onclick={() => {
              settings.data.preferred = o.v;
              settings.save();
            }}>{o.label}</button
          >
        {/each}
      </div>
      <p class="panel-note">
        {settings.data.preferred === 'word'
          ? 'Keeps looking until a strong match with word timing turns up; line timing is kept as a fallback.'
          : 'Stops at the first strong match with any timing.'}
      </p>
    </section>

    <section class="group" in:rise={{ delay: 340 }}>
      <h2 class="panel-title">Translations</h2>
      <div class="choices" role="radiogroup" aria-label="Translations">
        {#each [{ v: true, label: 'Show' }, { v: false, label: 'Hide' }] as const as o (o.label)}
          <button
            class="capsule choice press"
            role="radio"
            aria-checked={settings.data.translation === o.v}
            onclick={() => {
              settings.data.translation = o.v;
              settings.save();
            }}>{o.label}</button
          >
        {/each}
      </div>
      <p class="panel-note">Shown under each line when the source has them: QQ Music, NetEase Cloud Music and KuGou Music translate into Simplified Chinese.</p>
      <div class="choices" role="radiogroup" aria-label="Chinese translations">
        {#each [{ v: 'sent', label: 'As Sent', lang: undefined }, { v: 'hant', label: '繁體中文', lang: 'zh-Hant' }, { v: 'hans', label: '简体中文', lang: 'zh-Hans' }] as const as o (o.v)}
          <button
            class="capsule choice press"
            role="radio"
            lang={o.lang}
            aria-checked={settings.data.chinese === o.v}
            disabled={!settings.data.translation}
            onclick={() => {
              settings.data.chinese = o.v;
              settings.save();
            }}>{o.label}</button
          >
        {/each}
      </div>
      <p class="panel-note">
        {#if settings.data.chinese === 'hant'}
          Chinese translations are converted to Traditional Chinese with Taiwan’s usual words (视频 → 影片). The dictionary (about 400 kB) loads the first time it’s needed.
        {:else if settings.data.chinese === 'hans'}
          Translations sent in Traditional Chinese are converted to Simplified Chinese with Mainland China’s usual words (軟體 → 软件). The dictionary (about 40 kB) loads the first time it’s needed.
        {:else}
          Chinese translations are shown as the source sends them, usually in Simplified Chinese.
        {/if}
      </p>
    </section>

    <section class="group" in:rise={{ delay: 380 }}>
      <h2 class="panel-title">Lyrics Cache</h2>
      <div class="buttons">
        <button class="capsule press" onclick={clear} disabled={cleared}>
          {#if cleared}<span class="done"><Icon name="check" size={15} weight={2.6} /></span> Cleared{:else}Clear Cache{/if}
        </button>
        <button class="capsule press" onclick={() => settings.reset()}>Reset Sources</button>
      </div>
      <p class="panel-note">Tokens and cookies are stored only in this browser and sent only to their own service, through your lyrics proxy.</p>
    </section>

    <section class="group" in:rise={{ delay: 420 }}>
      <h2 class="panel-title">Spotify</h2>
      {#if !fromEnv}
        <label class="field">
          <span>Client ID</span>
          <input class="glass-field mono" bind:value={clientId} placeholder="Required" autocomplete="off" spellcheck="false" />
        </label>
      {/if}
      <div class="buttons">
        <button class="capsule danger press" onclick={onlogout}>Log Out</button>
      </div>
    </section>
  </div>
</section>

<style>
  .panel-scroll:focus {
    outline: none;
  }
  .top {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 8px;
  }
  .sources {
    list-style: none;
    margin: 6px 0 0;
    padding: 0;
  }
  .sources li {
    position: relative;
    margin-left: -8px;
    transition: transform var(--spring-bouncy-ms) var(--spring-bouncy);
  }
  .sources li.dragging {
    z-index: 2;
    transition: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 58px;
  }
  .dragging .row {
    filter: drop-shadow(0 10px 24px rgb(0 0 0 / 0.35));
  }
  .dragging .lyric-line {
    transform: scale(1.04);
  }

  .handle {
    align-self: stretch;
    flex: none;
    width: 32px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: rgb(255 255 255 / 0.28);
    mix-blend-mode: plus-lighter;
    cursor: grab;
    touch-action: none;
    transition: color 0.2s ease;
  }
  .handle:hover,
  .dragging .handle {
    color: rgb(255 255 255 / 0.7);
  }
  .dragging .handle {
    cursor: grabbing;
  }

  .toggle {
    flex: 1;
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
  .toggle .lyric-line {
    transform-origin: 0 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
  .toggle:hover .lyric-line:not(.lit) {
    color: rgb(255 255 255 / 0.5);
  }
  .toggle:active .lyric-line {
    transform: scale(0.97);
    transition-duration: 0.12s;
  }
  .toggle:focus-visible {
    outline: none;
  }
  .toggle:focus-visible .lyric-line {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 5px;
  }
  .tag {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: rgb(255 255 255 / 0.32);
    mix-blend-mode: plus-lighter;
  }
  .tag.warn {
    color: #ffd08a;
    mix-blend-mode: normal;
  }
  .more {
    flex: none;
  }

  .details {
    padding: 0 0 14px 38px;
  }
  .details .panel-note {
    margin-top: 0;
  }

  .field {
    display: grid;
    gap: 6px;
    margin-top: 12px;
    max-width: 30em;
  }
  .field > span {
    font-size: 13px;
    font-weight: 700;
    color: rgb(255 255 255 / 0.55);
    mix-blend-mode: plus-lighter;
  }
  .field small {
    font-size: 13px;
    line-height: 1.4;
    color: rgb(255 255 255 / 0.4);
    mix-blend-mode: plus-lighter;
  }

  .group {
    margin-top: 40px;
  }
  .choices,
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .choice {
    /* Three choices still share a row on a phone; two keep their full width. */
    flex: 1 1 0;
    min-width: 96px;
    max-width: 132px;
  }
  .done {
    display: grid;
    animation: pop var(--spring-bouncy-ms) var(--spring-bouncy);
  }
  @keyframes pop {
    from {
      transform: scale(0);
    }
  }

  @media (min-width: 820px) and (orientation: landscape) {
    .row {
      min-height: 64px;
    }
  }
</style>
