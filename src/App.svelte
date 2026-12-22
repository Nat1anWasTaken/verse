<script lang="ts">
  import { onMount } from 'svelte';
  import Login from './components/Login.svelte';
  import NowPlaying from './components/NowPlaying.svelte';
  import { handleRedirect, isLoggedIn, logout } from './lib/spotify/auth.ts';
  import { DemoPlayer } from './lib/spotify/demo.svelte.ts';

  const hasParam = (name: string) => new URLSearchParams(location.search).has(name);
  const demo = hasParam('demo');

  let ready = $state(false);
  let loggedIn = $state(false);
  let loginError = $state<string | null>(null);

  onMount(async () => {
    loginError = await handleRedirect();
    loggedIn = isLoggedIn();
    ready = true;
  });

  function signOut() {
    logout();
    loggedIn = false;
  }
</script>

{#if demo}
  <NowPlaying locked={hasParam('lock')} still={hasParam('still')} player={new DemoPlayer()} onlogout={() => location.assign('/')} />
{:else if ready}
  {#if loggedIn}
    <NowPlaying locked={hasParam('lock')} still={hasParam('still')} onlogout={signOut} />
  {:else}
    <Login error={loginError} />
  {/if}
{/if}
