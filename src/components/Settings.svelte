<script lang="ts">
  import { onMount } from 'svelte';
  import { clearCache } from '../lib/lyrics/cache.ts';
  import { PROVIDERS } from '../lib/lyrics/providers.ts';
  import { getClientId, setClientId } from '../lib/spotify/auth.ts';
  import { settings } from '../lib/settings.svelte.ts';
  import Icon from './Icon.svelte';

  let { onclose, onlogout, onchange }: { onclose: () => void; onlogout: () => void; onchange: () => void } = $props();

  let dialog: HTMLDialogElement;
  let open = $state<string | null>(null);
  let cleared = $state(false);
  let clientId = $state(getClientId());
  const fromEnv = !!import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  const startSignature = settings.signature;
  const startConfig = JSON.stringify(settings.data.config);

  const ordered = $derived(settings.data.order.map((id) => PROVIDERS.find((p) => p.id === id)!).filter(Boolean));

  onMount(() => dialog.showModal());

  function close() {
    if (!fromEnv) setClientId(clientId);
    if (settings.signature !== startSignature || JSON.stringify(settings.data.config) !== startConfig) onchange();
    onclose();
  }

  async function clear() {
    await clearCache();
    cleared = true;
  }
</script>

<dialog bind:this={dialog} onclose={close} onclick={(e) => e.target === dialog && dialog.close()}>
  <div class="sheet">
    <header>
      <h2>Settings</h2>
      <button class="icon" aria-label="Close" onclick={() => dialog.close()}><Icon name="close" /></button>
    </header>

    <section>
      <h3>Lyric sources</h3>
      <p class="help">Tried in this order. The first strong match with the timing below is used; otherwise the best one found.</p>
      <ol class="providers">
        {#each ordered as p, i (p.id)}
          {@const on = !settings.data.disabled.includes(p.id)}
          {@const missing = p.isConfigured && !p.isConfigured(settings.configOf(p.id))}
          <li class:off={!on}>
            <div class="row">
              <label class="switch">
                <input type="checkbox" checked={on} onchange={() => settings.toggle(p.id)} />
                <span>{p.name}</span>
              </label>
              {#if missing && on}<span class="tag">Needs setup</span>{/if}
              <div class="order">
                <button class="icon sm" aria-label="Move {p.name} up" disabled={i === 0} onclick={() => settings.move(p.id, -1)}><Icon name="up" size={16} /></button>
                <button class="icon sm" aria-label="Move {p.name} down" disabled={i === ordered.length - 1} onclick={() => settings.move(p.id, 1)}><Icon name="down" size={16} /></button>
              </div>
            </div>
            {#if p.description || p.settings?.length}
              <button class="more" onclick={() => (open = open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                {open === p.id ? 'Hide' : p.settings?.length ? 'Set up' : 'About'}
              </button>
            {/if}
            {#if open === p.id}
              <div class="details">
                {#if p.description}<p class="help">{p.description}</p>{/if}
                {#each p.settings ?? [] as f (f.key)}
                  <label class="field">
                    <span>{f.label}</span>
                    <input
                      type={f.secret ? 'password' : 'text'}
                      value={settings.configOf(p.id)[f.key] ?? ''}
                      placeholder={f.placeholder ?? ''}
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
      <div class="inline">
        <span>Prefer</span>
        <label><input type="radio" name="timing" checked={settings.data.preferred === 'word'} onchange={() => ((settings.data.preferred = 'word'), settings.save())} /> word-synced</label>
        <label><input type="radio" name="timing" checked={settings.data.preferred === 'line'} onchange={() => ((settings.data.preferred = 'line'), settings.save())} /> any synced</label>
      </div>
      <p class="help">Tokens and cookies are stored only in this browser and sent only to their own service, through your lyrics proxy.</p>
      <div class="buttons">
        <button onclick={clear}>{cleared ? 'Cache cleared' : 'Clear lyrics cache'}</button>
        <button onclick={() => settings.reset()}>Reset sources</button>
      </div>
    </section>

    <section>
      <h3>Spotify</h3>
      {#if !fromEnv}
        <label class="field">
          <span>Client ID</span>
          <input bind:value={clientId} autocomplete="off" spellcheck="false" />
        </label>
      {/if}
      <div class="buttons">
        <button class="danger" onclick={() => (dialog.close(), onlogout())}>Log out</button>
      </div>
    </section>
  </div>
</dialog>

<style>
  dialog {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    max-width: 100vw;
    max-height: 100dvh;
    width: min(560px, 100vw);
    margin: auto;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
    backdrop-filter: blur(6px);
  }
  .sheet {
    max-height: min(86dvh, 900px);
    overflow: auto;
    background: rgb(28 28 30 / 0.92);
    backdrop-filter: blur(40px) saturate(1.5);
    -webkit-backdrop-filter: blur(40px) saturate(1.5);
    border-radius: 22px;
    padding: 6px 20px 20px;
  }
  @media (max-width: 600px) {
    dialog {
      margin: auto 0 0;
      width: 100vw;
    }
    .sheet {
      border-radius: 22px 22px 0 0;
      padding-bottom: max(20px, env(safe-area-inset-bottom));
    }
  }
  header {
    position: sticky;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 0 8px;
    background: inherit;
  }
  h2 {
    margin: 0;
    font-size: 22px;
  }
  h3 {
    margin: 18px 0 4px;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-2);
  }
  .help {
    margin: 4px 0 10px;
    font-size: 13px;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .providers {
    list-style: none;
    margin: 0;
    padding: 0;
    border-radius: var(--radius);
    background: rgb(255 255 255 / 0.06);
  }
  .providers li {
    padding: 10px 12px;
    border-bottom: 1px solid rgb(255 255 255 / 0.07);
  }
  .providers li:last-child {
    border-bottom: 0;
  }
  .providers li.off .switch span {
    color: var(--fg-3);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .switch {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }
  .switch input {
    width: 18px;
    height: 18px;
    accent-color: #fff;
  }
  .tag {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgb(255 200 100 / 0.18);
    color: #ffd59a;
  }
  .order {
    display: flex;
    gap: 4px;
  }
  .more {
    margin: 4px 0 0 28px;
    padding: 0;
    border: 0;
    background: none;
    font-size: 13px;
    color: var(--fg-2);
    text-decoration: underline;
    cursor: pointer;
  }
  .details {
    margin: 6px 0 4px 28px;
  }
  .field {
    display: grid;
    gap: 4px;
    margin: 8px 0;
    font-size: 13px;
    color: var(--fg-2);
  }
  .field input {
    padding: 9px 11px;
    border-radius: 10px;
    border: 1px solid rgb(255 255 255 / 0.12);
    background: rgb(0 0 0 / 0.25);
    color: var(--fg);
  }
  .field small {
    color: var(--fg-3);
    line-height: 1.4;
  }
  .inline {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    align-items: center;
    margin: 14px 0 4px;
    font-size: 14px;
  }
  .inline span {
    color: var(--fg-2);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .buttons button {
    padding: 9px 14px;
    border: 0;
    border-radius: 999px;
    background: var(--glass);
    cursor: pointer;
  }
  .buttons .danger {
    color: #ff9b8f;
  }
  .icon {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: var(--glass);
    cursor: pointer;
  }
  .icon.sm {
    width: 28px;
    height: 28px;
  }
  .icon:disabled {
    opacity: 0.3;
    cursor: default;
  }
</style>
