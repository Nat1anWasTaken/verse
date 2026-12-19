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
  import Button from './ui/Button.svelte';
  import ChoiceGroup from './ui/ChoiceGroup.svelte';
  import IconButton from './ui/IconButton.svelte';
  import LineButton from './ui/LineButton.svelte';
  import TextField from './ui/TextField.svelte';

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

  const save = () => settings.save();
  const STOP_AT = [
    { value: 'word', label: 'Word-synced' },
    { value: 'line', label: 'Any synced' },
  ] as const;
  const TRANSLATIONS = [
    { value: true, label: 'Show' },
    { value: false, label: 'Hide' },
  ];
  const PREFER_TRANSLATIONS = [
    { value: false, label: 'Any Source' },
    { value: true, label: 'Translated' },
  ];
  const CHINESE = [
    { value: 'sent', label: 'As Sent' },
    { value: 'hant', label: '繁體中文', lang: 'zh-Hant' },
    { value: 'hans', label: '简体中文', lang: 'zh-Hans' },
  ] as const;

  const flipMs = reducedMotion() ? 0 : springs.smooth.ms;
  const slideMs = reducedMotion() ? 0 : 320;
</script>

<section class="panel" aria-label="Settings" in:panelIn out:panelOut>
  <div class="panel-scroll" bind:this={scroller} tabindex="-1">
    {#if onclose}
      <div class="top"><Button onclick={onclose}>Done</Button></div>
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
            <LineButton label={p.name} lit={on} lifted={dragId === p.id} role="switch" aria-checked={on} onclick={() => settings.toggle(p.id)}>
              {#snippet detail()}
                {#if !on}<span class="tag">Off</span>{:else if setup}<span class="tag warn">Needs setup</span>{/if}
              {/snippet}
            </LineButton>
            <IconButton
              icon={openId === p.id ? 'up' : 'more'}
              size={15}
              weight={2.4}
              label="About {p.name}"
              expanded={openId === p.id}
              pressed={openId === p.id}
              onclick={() => (openId = openId === p.id ? null : p.id)}
            />
          </div>

          {#if openId === p.id}
            <div class="details" transition:slide={{ duration: slideMs, easing: springs.smooth.ease }}>
              {#if p.description}<p class="panel-note">{p.description}</p>{/if}
              {#if p.settings?.length}
                <div class="fields">
                  {#each p.settings as f (f.key)}
                    <TextField
                      label={f.label}
                      mono={f.secret}
                      secret={f.secret}
                      value={settings.configOf(p.id)[f.key] ?? ''}
                      placeholder={f.placeholder ?? (f.label.includes('optional') ? 'Optional' : 'Required')}
                      help={f.help}
                      oninput={(e) => settings.setConfig(p.id, f.key, e.currentTarget.value)}
                    />
                  {/each}
                </div>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    <p class="panel-note">Tried from the top. Tap a source to turn it on or off; drag <Icon name="grip" size={12} /> to reorder.</p>

    <section class="group" in:rise={{ delay: 300 }}>
      <h2 class="panel-title">Stop Searching At</h2>
      <ChoiceGroup label="Stop searching at" options={STOP_AT} bind:value={settings.data.preferred} onchange={save} />
      <p class="panel-note">
        {settings.data.preferred === 'word'
          ? 'Keeps looking until a strong match with word timing turns up; line timing is kept as a fallback.'
          : 'Stops at the first strong match with any timing.'}
      </p>
    </section>

    <section class="group" in:rise={{ delay: 340 }}>
      <h2 class="panel-title">Translations</h2>
      <ChoiceGroup label="Translations" options={TRANSLATIONS} bind:value={settings.data.translation} onchange={save} />
      <p class="panel-note">Shown under each line when the source has them: QQ Music, NetEase Cloud Music and KuGou Music translate into Simplified Chinese.</p>
      <ChoiceGroup
        label="Sources with translations"
        options={PREFER_TRANSLATIONS}
        bind:value={settings.data.preferTranslations}
        disabled={!settings.data.translation}
        onchange={save}
      />
      <p class="panel-note">
        {settings.data.preferTranslations
          ? 'Keeps looking, in your source order, until a strong match with a translation turns up; one without is kept as a fallback. Songs no source translates (most in Chinese) wait for every source.'
          : 'Sources are chosen by order and timing alone; translations are shown when the chosen one has them.'}
      </p>
      <ChoiceGroup
        label="Chinese translations"
        options={CHINESE}
        bind:value={settings.data.chinese}
        disabled={!settings.data.translation}
        onchange={save}
      />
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
        <Button onclick={clear} disabled={cleared}>
          {#if cleared}<span class="done"><Icon name="check" size={15} weight={2.6} /></span> Cleared{:else}Clear Cache{/if}
        </Button>
        <Button onclick={() => settings.reset()}>Reset Sources</Button>
      </div>
      <p class="panel-note">Tokens and cookies are stored only in this browser and sent only to their own service, through your lyrics proxy.</p>
    </section>

    <section class="group" in:rise={{ delay: 420 }}>
      <h2 class="panel-title">Spotify</h2>
      {#if !fromEnv}
        <div class="fields">
          <TextField label="Client ID" mono bind:value={clientId} placeholder="Required" />
        </div>
      {/if}
      <div class="buttons">
        <Button variant="danger" onclick={onlogout}>Log Out</Button>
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

  .details {
    padding: 0 0 14px 38px;
  }
  .details .panel-note {
    margin-top: 0;
  }

  .fields {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }

  .group {
    margin-top: 40px;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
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
