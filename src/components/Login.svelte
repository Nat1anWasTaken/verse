<script lang="ts">
  import { getClientId, login, redirectUri, setClientId } from '../lib/spotify/auth.ts';
  import { rise } from '../lib/motion.ts';
  import Icon from './Icon.svelte';
  import Spinner from './ui/Spinner.svelte';

  let { error = null }: { error?: string | null } = $props();
  const fromEnv = !!import.meta.env.VITE_SPOTIFY_CLIENT_ID;
  let clientId = $state(getClientId());
  let busy = $state(false);
  let message = $state<string | null>(null);
  let copied = $state(false);
  let shakes = $state(0);

  async function copyUri() {
    try {
      await navigator.clipboard.writeText(redirectUri());
      copied = true;
      setTimeout(() => (copied = false), 1600);
    } catch {
      /* the text is selectable anyway */
    }
  }

  async function start() {
    message = null;
    if (!fromEnv) setClientId(clientId);
    if (!getClientId()) {
      message = 'Enter the client ID of your Spotify app.';
      shakes++;
      return;
    }
    busy = true;
    try {
      await login();
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
      shakes++;
      busy = false;
    }
  }
</script>

<am-lyrics-background class="bg sheet-host" src="/icons/backdrop.png">
  <main class="login">
    <img class="logo" src="/icons/icon.svg" alt="" width="84" height="84" in:rise={{ y: 18 }} />
    <h1 in:rise={{ delay: 60 }}>Verse</h1>
    <p class="lead" in:rise={{ delay: 110 }}>Synced lyrics for what you're playing on Spotify, with playback controls.</p>

    {#if !fromEnv}
      <div class="setup" in:rise={{ delay: 160 }}>
        <label class="field">
          <span>Spotify Client ID</span>
          <input bind:value={clientId} placeholder="32 hex characters" autocomplete="off" spellcheck="false" />
        </label>
        <p class="hint">
          Create an app at <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com</a>, tick
          <em>Web API</em>, and add this redirect URI:
        </p>
        <button class="uri press" onclick={copyUri} title="Copy">
          <code>{redirectUri()}</code>
          <span class="copy" class:copied>{#if copied}<Icon name="check" size={15} weight={2.6} /> Copied{:else}Copy{/if}</span>
        </button>
      </div>
    {/if}

    <div class="cta" in:rise={{ delay: 210 }}>
      {#key shakes}
        <button class="primary press" class:shake={shakes > 0} onclick={start} disabled={busy}>
          {#if busy}<Spinner size={17} /> Opening Spotify…{:else}Log In with Spotify{/if}
        </button>
      {/key}
      {#if message || error}<p class="error" role="alert" in:rise={{ y: -4 }}>{message ?? error}</p>{/if}
      <a class="demo press" href="/?demo">Try the Demo</a>
    </div>
    <p class="hint small" in:rise={{ delay: 260 }}>Controlling playback needs Spotify Premium. Your Spotify login stays in this browser; lyric lookups go through this app's proxy.</p>
  </main>
</am-lyrics-background>

<style>
  .bg {
    position: fixed;
    inset: 0;
  }
  .login {
    height: 100%;
    max-width: 420px;
    margin: 0 auto;
    padding: max(32px, env(safe-area-inset-top)) 24px max(32px, env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 12px;
    text-align: center;
    overflow-y: auto;
  }
  .logo {
    border-radius: 22.5%;
    box-shadow: 0 16px 40px rgb(0 0 0 / 0.35);
  }
  h1 {
    margin: 10px 0 0;
    font-family: var(--font-display);
    font-size: 34px;
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  .lead {
    margin: 0 0 14px;
    max-width: 320px;
    color: rgb(255 255 255 / 0.65);
    mix-blend-mode: plus-lighter;
    font-size: 17px;
    line-height: 1.35;
  }
  .setup {
    width: 100%;
    display: grid;
    gap: 10px;
    text-align: left;
  }
  .field {
    display: grid;
    gap: 7px;
  }
  .field span {
    margin-left: 4px;
    font-size: 13px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    color: rgb(255 255 255 / 0.55);
  }
  input {
    width: 100%;
    padding: 13px 14px;
    border: 0;
    border-radius: 12px;
    background: rgb(0 0 0 / 0.28);
    color: var(--fg);
    font-family: var(--font-mono);
    font-size: 16px;
    outline: none;
    box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.12);
    transition: box-shadow 0.2s ease;
  }
  input:focus {
    box-shadow:
      inset 0 0 0 0.5px rgb(255 255 255 / 0.12),
      0 0 0 3px rgb(255 255 255 / 0.25);
  }
  input::placeholder {
    color: rgb(255 255 255 / 0.3);
  }
  .hint {
    margin: 0 4px;
    color: rgb(255 255 255 / 0.6);
    font-size: 14px;
    line-height: 1.45;
  }
  .hint.small {
    margin-top: 8px;
    font-size: 12px;
    color: rgb(255 255 255 / 0.4);
    text-align: center;
  }
  .hint a {
    color: var(--fg);
  }
  .uri {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    border: 0;
    border-radius: 12px;
    background: rgb(0 0 0 / 0.28);
    cursor: pointer;
    text-align: left;
  }
  .uri:active {
    transform: scale(0.98);
  }
  code {
    flex: 1;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 14px;
    word-break: break-all;
    user-select: all;
  }
  .copy {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.14);
    font-size: 13px;
    font-weight: 600;
  }
  .copy.copied {
    color: var(--green);
  }
  .cta {
    width: 100%;
    display: grid;
    gap: 14px;
    margin-top: 10px;
  }
  .primary {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    min-height: 50px;
    padding: 0 20px;
    border: 0;
    border-radius: 14px;
    background: #fff;
    color: #000;
    font-weight: 600;
    font-size: 17px;
    cursor: pointer;
  }
  .primary:active:not(:disabled) {
    transform: scale(0.96);
  }
  .primary:disabled {
    opacity: 0.7;
    cursor: default;
  }
  .shake {
    animation: shake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  }
  @keyframes shake {
    10%,
    90% {
      transform: translateX(-2px);
    }
    20%,
    80% {
      transform: translateX(4px);
    }
    30%,
    50%,
    70% {
      transform: translateX(-8px);
    }
    40%,
    60% {
      transform: translateX(8px);
    }
  }
  .demo {
    justify-self: center;
    padding: 4px 8px;
    color: var(--fg);
    font-size: 17px;
    font-weight: 500;
    text-decoration: none;
  }
  .demo:active {
    opacity: 0.5;
  }
  .error {
    margin: 0;
    color: #ff8a80;
    font-size: 14px;
  }
</style>
