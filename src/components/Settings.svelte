<script lang="ts">
  import { flip } from 'svelte/animate';
  import { clearCache } from '../lib/lyrics/cache.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import { reducedMotion, springs } from '../lib/motion.ts';
  import { getClientId, setClientId } from '../lib/spotify/auth.ts';
  import { settings, type Timing } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';
  import Segmented from './ui/Segmented.svelte';
  import Sheet from './ui/Sheet.svelte';
  import Switch from './ui/Switch.svelte';

  let { onclose, onlogout, onchange }: { onclose: () => void; onlogout: () => void; onchange: () => void } = $props();

  let detailId = $state<string | null>(null);
  let cleared = $state(false);
  let clientId = $state(getClientId());
  let scrolled = $state({ root: false, detail: false });
  let leaving: 'logout' | null = null;
  const fromEnv = !!import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const startSignature = settings.signature;
  const startConfig = JSON.stringify(settings.data.config);

  const ordered = $derived(settings.data.order.map((id) => PROVIDERS.find((p) => p.id === id)!).filter(Boolean));
  const detail = $derived(detailId ? PROVIDERS.find((p) => p.id === detailId) : undefined);
  const isOn = (id: string) => !settings.data.disabled.includes(id);
  const needsSetup = (id: string) => {
    const p = PROVIDERS.find((x) => x.id === id);
    return !!p?.isConfigured && !p.isConfigured(settings.configOf(id));
  };

  function finish() {
    if (!fromEnv) setClientId(clientId);
    if (settings.signature !== startSignature || JSON.stringify(settings.data.config) !== startConfig) onchange();
    onclose();
    if (leaving === 'logout') onlogout();
  }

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
    // Keep the row under the finger, wherever its slot now is.
    dragY = Math.max(-grab.from * grab.h - 8, Math.min((last - grab.from) * grab.h + 8, dy)) - (to - grab.from) * grab.h;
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
      settings.move(id, e.key === 'ArrowUp' ? -1 : 1);
    }
  }

  const flipMs = reducedMotion() ? 0 : springs.smooth.ms;

  // ── Pushing and popping the detail page ─────────────────────────────────
  function push(_: Element) {
    if (reducedMotion()) return { duration: 0, css: () => '' };
    const s = springs.sheet;
    return { duration: s.ms, easing: s.ease, css: (t: number) => `transform: translateX(${(1 - t) * 100}%)` };
  }
  function pop(_: Element) {
    if (reducedMotion()) return { duration: 0, css: () => '' };
    return { duration: 320, easing: (t: number) => 1 - Math.pow(1 - t, 3), css: (t: number) => `transform: translateX(${(1 - t) * 100}%)` };
  }
</script>

{#snippet nav(title: string, page: 'root' | 'detail', close: () => void)}
  <header class="nav" class:scrolled={scrolled[page]} data-sheet-drag>
    <div class="side">
      {#if page === 'detail'}
        <button class="nav-button back press" onclick={() => (detailId = null)}><Icon name="back" size={22} weight={2.4} /><span>Settings</span></button>
      {/if}
    </div>
    <h2>{title}</h2>
    <div class="side end">
      {#if page === 'root'}<button class="nav-button done press" onclick={close}>Done</button>{/if}
    </div>
  </header>
{/snippet}

<Sheet label="Settings" onclose={finish}>
  {#snippet children(close)}
    <div class="stack">
      <section class="page" class:covered={!!detail} inert={!!detail}>
        {@render nav('Settings', 'root', close)}
        <div class="scroll" onscroll={(e) => (scrolled.root = e.currentTarget.scrollTop > 4)}>
          <h3>Lyric Sources</h3>
          <ul class="group sources">
            {#each ordered as p (p.id)}
              {@const on = isOn(p.id)}
              <li
                class:dragging={dragId === p.id}
                style:transform={dragId === p.id ? `translateY(${dragY}px) scale(1.02)` : undefined}
                animate:flip={{ duration: dragId === p.id ? 0 : flipMs, easing: springs.smooth.ease }}
              >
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
                <button class="row-main" onclick={() => (detailId = p.id)}>
                  <span class="text">
                    <span class="name" class:dim={!on}>{p.name}</span>
                    {#if on && needsSetup(p.id)}<span class="sub warn">Needs setup</span>{/if}
                  </span>
                  <span class="chev"><Icon name="forward" size={14} weight={2.6} /></span>
                </button>
                <Switch checked={on} label="Use {p.name}" onchange={() => settings.toggle(p.id)} />
              </li>
            {/each}
          </ul>
          <p class="footer">Tried from the top. Drag <Icon name="grip" size={12} /> to change the order; tap a source for details and setup.</p>

          <h3>Stop Searching At</h3>
          <div class="group">
            <div class="row pad">
              <Segmented
                label="Preferred timing"
                value={settings.data.preferred}
                options={[
                  { value: 'word', label: 'Word-synced' },
                  { value: 'line', label: 'Any synced' },
                ]}
                onchange={(v: Timing) => {
                  settings.data.preferred = v;
                  settings.save();
                }}
              />
            </div>
          </div>
          <p class="footer">
            {settings.data.preferred === 'word'
              ? 'Keeps looking until a strong match with word timing turns up; line timing is kept as a fallback.'
              : 'Stops at the first strong match with any timing.'}
          </p>

          <ul class="group">
            <li>
              <button class="action press-row" onclick={clear} disabled={cleared}>
                <span>Clear Lyrics Cache</span>
                {#if cleared}<span class="done-check"><Icon name="check" size={18} weight={2.6} /></span>{/if}
              </button>
            </li>
            <li><button class="action press-row" onclick={() => settings.reset()}>Reset Sources</button></li>
          </ul>
          <p class="footer">Tokens and cookies are stored only in this browser and sent only to their own service, through your lyrics proxy.</p>

          <h3>Spotify</h3>
          <ul class="group">
            {#if !fromEnv}
              <li>
                <label class="row field-inline">
                  <span>Client ID</span>
                  <input bind:value={clientId} placeholder="Required" autocomplete="off" spellcheck="false" />
                </label>
              </li>
            {/if}
            <li>
              <button
                class="action destructive press-row"
                onclick={() => {
                  leaving = 'logout';
                  close();
                }}>Log Out</button
              >
            </li>
          </ul>
          <div class="end-space"></div>
        </div>
      </section>

      {#if detail}
        {@const on = isOn(detail.id)}
        <section class="page detail" in:push out:pop>
          {@render nav(detail.name, 'detail', close)}
          <div class="scroll" onscroll={(e) => (scrolled.detail = e.currentTarget.scrollTop > 4)}>
            <ul class="group first">
              <li>
                <div class="row">
                  <span class="grow">Use for Lyrics</span>
                  <Switch checked={on} label="Use {detail.name}" onchange={() => settings.toggle(detail.id)} />
                </div>
              </li>
            </ul>
            {#if detail.description}<p class="footer">{detail.description}</p>{/if}

            {#each detail.settings ?? [] as f (f.key)}
              <h3>{f.label}</h3>
              <div class="group">
                <input
                  class="row field"
                  class:mono={f.secret}
                  type={f.secret ? 'password' : 'text'}
                  aria-label={f.label}
                  value={settings.configOf(detail.id)[f.key] ?? ''}
                  placeholder={f.placeholder ?? (f.label.includes('optional') ? 'Optional' : 'Required')}
                  autocomplete="off"
                  spellcheck="false"
                  oninput={(e) => settings.setConfig(detail.id, f.key, e.currentTarget.value)}
                />
              </div>
              {#if f.help}<p class="footer">{f.help}</p>{/if}
            {/each}

            {#if on && needsSetup(detail.id)}
              <p class="footer warn-note">Skipped until it's set up.</p>
            {/if}
            <div class="end-space"></div>
          </div>
        </section>
      {/if}
    </div>
  {/snippet}
</Sheet>

<style>
  .stack {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .page {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--grouped);
    transition:
      transform var(--spring-sheet-ms) var(--spring-sheet),
      filter var(--spring-sheet-ms) ease;
  }
  .page.covered {
    transform: translateX(-28%);
    filter: brightness(0.75);
  }
  .page.detail {
    box-shadow: -8px 0 30px rgb(0 0 0 / 0.35);
  }

  /* Navigation bar: transparent until content scrolls under it. */
  .nav {
    position: relative;
    z-index: 1;
    flex: none;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
    height: 56px;
    padding: 6px 8px 0;
    border-bottom: 0.5px solid transparent;
    transition:
      background-color 0.2s ease,
      border-color 0.2s ease;
  }
  .nav.scrolled {
    background: rgb(28 28 30 / 0.8);
    backdrop-filter: blur(20px) saturate(1.8);
    -webkit-backdrop-filter: blur(20px) saturate(1.8);
    border-bottom-color: var(--separator);
  }
  .nav h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 50vw;
  }
  .side {
    display: flex;
    min-width: 0;
  }
  .side.end {
    justify-content: flex-end;
  }
  .nav-button {
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    background: none;
    color: var(--accent);
    font-size: 17px;
    cursor: pointer;
  }
  .nav-button.back {
    padding-left: 2px;
  }
  .nav-button.done {
    font-weight: 600;
  }
  .nav-button:active {
    opacity: 0.5;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0 16px max(24px, env(safe-area-inset-bottom));
    margin-top: -56px;
    padding-top: 56px;
  }

  /* Inset grouped lists. */
  h3 {
    margin: 22px 16px 7px;
    font-size: 13px;
    font-weight: 400;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .group {
    list-style: none;
    margin: 0;
    padding: 0;
    border-radius: 10px;
    background: var(--grouped-2);
  }
  .group.first,
  .footer + .group {
    margin-top: 22px;
  }
  .group > li {
    position: relative;
  }
  .group > li + li::before {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    left: 16px;
    border-top: 0.5px solid var(--separator);
  }
  .sources > li + li::before {
    left: 52px;
  }
  .footer {
    margin: 7px 16px 0;
    font-size: 13px;
    line-height: 1.38;
    color: var(--fg-2);
  }
  .footer :global(svg) {
    vertical-align: -1px;
  }
  .warn-note {
    color: var(--orange);
  }
  .end-space {
    height: 24px;
  }

  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 6px 16px;
    font-size: 17px;
  }
  .row.pad {
    padding-block: 10px;
  }
  .row.pad > :global(*) {
    flex: 1;
  }
  .grow {
    flex: 1;
  }

  /* A source row: ≡ handle, name (tap for details), switch. */
  .sources li {
    display: flex;
    align-items: center;
    min-height: 52px;
    padding-right: 16px;
    border-radius: 10px;
    background: var(--grouped-2);
    transition:
      transform var(--spring-bouncy-ms) var(--spring-bouncy),
      box-shadow 0.25s ease,
      background-color 0.25s ease;
  }
  .sources li.dragging {
    z-index: 2;
    background: var(--grouped-3);
    box-shadow: 0 12px 30px rgb(0 0 0 / 0.45);
    transition:
      box-shadow 0.25s ease,
      background-color 0.25s ease;
  }
  .sources li.dragging::before,
  .sources li.dragging + li::before {
    opacity: 0;
  }
  .handle {
    align-self: stretch;
    flex: none;
    width: 52px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: var(--fg-3);
    cursor: grab;
    touch-action: none;
  }
  .dragging .handle {
    cursor: grabbing;
    color: var(--fg-2);
  }
  .row-main {
    flex: 1;
    min-width: 0;
    align-self: stretch;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-right: 12px;
    padding: 6px 0;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .row-main:active .name {
    opacity: 0.5;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 1px;
  }
  .name {
    font-size: 17px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: color 0.2s ease;
  }
  .name.dim {
    color: var(--fg-2);
  }
  .sub {
    font-size: 13px;
    color: var(--fg-2);
  }
  .sub.warn {
    color: var(--orange);
  }
  .chev {
    color: var(--fg-3);
    display: grid;
  }

  /* Tappable rows: the whole row highlights, as table cells do. */
  .action {
    width: 100%;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px;
    border: 0;
    border-radius: inherit;
    background: none;
    color: var(--accent);
    font-size: 17px;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.3s ease;
  }
  .group > li:first-child .action {
    border-radius: 10px 10px 0 0;
  }
  .group > li:last-child .action {
    border-radius: 0 0 10px 10px;
  }
  .group > li:only-child .action {
    border-radius: 10px;
  }
  .action:active:not(:disabled) {
    background: var(--grouped-3);
    transition-duration: 0s;
  }
  .action:disabled {
    color: var(--fg-2);
    cursor: default;
  }
  .action.destructive {
    color: var(--red);
  }
  .done-check {
    display: grid;
    color: var(--green);
    animation: pop var(--spring-bouncy-ms) var(--spring-bouncy);
  }
  @keyframes pop {
    from {
      transform: scale(0);
      opacity: 0;
    }
  }

  /* Text fields. */
  .field-inline {
    cursor: text;
  }
  .field-inline span {
    flex: none;
  }
  .field-inline input,
  .field {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--fg);
    font-size: 17px;
    outline: none;
  }
  .field-inline input {
    text-align: right;
    font-family: var(--font-mono);
    font-size: 15px;
  }
  .field {
    width: 100%;
    border-radius: 10px;
  }
  .field.mono {
    font-family: var(--font-mono);
    font-size: 15px;
  }
  .field-inline input::placeholder,
  .field::placeholder {
    color: var(--fg-3);
    font-family: var(--font);
  }
  .field:focus-visible,
  .field-inline:has(input:focus-visible) {
    box-shadow: inset 0 0 0 2px rgb(10 132 255 / 0.6);
    border-radius: 10px;
  }
</style>
