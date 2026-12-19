<script lang="ts">
  import { getClientId, login, redirectUri, setClientId } from '../lib/spotify/auth.ts';

  let { error = null }: { error?: string | null } = $props();
  const fromEnv = !!import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  let clientId = $state(getClientId());
  let busy = $state(false);
  let message = $state<string | null>(null);

  async function start() {
    message = null;
    if (!fromEnv) setClientId(clientId);
    if (!getClientId()) {
      message = 'Enter the client ID of your Spotify app.';
      return;
    }
    busy = true;
    try {
      await login();
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
      busy = false;
    }
  }
</script>

<am-lyrics-background class="bg" src="/icons/backdrop.png">
  <main class="login">
    <img class="logo" src="/icons/icon.svg" alt="" width="88" height="88" />
    <h1>Verse</h1>
    <p class="lead">Synced lyrics for what you're playing on Spotify, with playback controls.</p>

    {#if !fromEnv}
      <label class="field">
        <span>Spotify client ID</span>
        <input bind:value={clientId} placeholder="32 hex characters" autocomplete="off" spellcheck="false" />
      </label>
      <p class="hint">
        Create an app at <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a>, tick
        <em>Web API</em>, and add this redirect URI:
        <code>{redirectUri()}</code>
      </p>
    {/if}

    <button class="primary" onclick={start} disabled={busy}>{busy ? 'Opening Spotify…' : 'Log in with Spotify'}</button>
    {#if message || error}<p class="error" role="alert">{message ?? error}</p>{/if}
    <a class="demo" href="/?demo">Try the demo without Spotify</a>
    <p class="hint small">Controlling playback needs Spotify Premium. Your Spotify login stays in this browser; lyric lookups go through this app's proxy.</p>
  </main>
</am-lyrics-background>

<style>
  .bg {
    position: fixed;
    inset: 0;
  }
  .login {
    height: 100%;
    max-width: 440px;
    margin: 0 auto;
    padding: max(32px, env(safe-area-inset-top)) 24px max(32px, env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
  }
  .logo {
    border-radius: 22%;
  }
  h1 {
    margin: 0;
    font-size: 40px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .lead {
    margin: 0 0 12px;
    color: var(--fg-2);
    font-size: 17px;
    line-height: 1.4;
  }
  .field {
    display: grid;
    gap: 6px;
    font-size: 13px;
    color: var(--fg-2);
  }
  input {
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid rgb(255 255 255 / 0.14);
    background: rgb(0 0 0 / 0.25);
    color: var(--fg);
    font-family: ui-monospace, monospace;
  }
  .hint {
    margin: 0;
    color: var(--fg-2);
    font-size: 14px;
    line-height: 1.5;
  }
  .hint.small {
    font-size: 12px;
    color: var(--fg-3);
  }
  .hint a {
    color: var(--fg);
  }
  code {
    display: block;
    margin-top: 6px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgb(0 0 0 / 0.3);
    user-select: all;
    word-break: break-all;
  }
  .primary {
    margin-top: 8px;
    padding: 14px;
    border: 0;
    border-radius: 999px;
    background: #fff;
    color: #000;
    font-weight: 600;
    font-size: 16px;
    cursor: pointer;
  }
  .primary:disabled {
    opacity: 0.6;
  }
  .demo {
    text-align: center;
    color: var(--fg-2);
    font-size: 14px;
  }
  .error {
    margin: 0;
    color: #ff8a80;
    font-size: 14px;
  }
</style>
