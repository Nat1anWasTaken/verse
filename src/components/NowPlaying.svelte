<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { LyricsController } from '../lib/lyrics/controller.svelte.ts';
  import { Player } from '../lib/spotify/player.svelte.ts';
  import { getDevices, type Device } from '../lib/spotify/api.ts';
  import Controls from './Controls.svelte';
  import Lyrics from './Lyrics.svelte';
  import Settings from './Settings.svelte';
  import SourceMenu from './SourceMenu.svelte';
  import Icon from './Icon.svelte';

  let { onlogout, player: given }: { onlogout: () => void; player?: Player } = $props();

  const player = untrack(() => given) ?? new Player();
  const lyrics = new LyricsController();
  let settingsOpen = $state(false);
  let sourceOpen = $state(false);
  let devices = $state<Device[] | null>(null);

  const np = $derived(player.nowPlaying);
  const artists = $derived(np?.track.artists.join(', ') ?? '');

  onMount(() => player.start());
  onDestroy(() => player.stop());

  $effect(() => {
    lyrics.spotifyUser = player.userId;
  });
  $effect(() => {
    const track = np?.track ?? null;
    untrack(() => lyrics.load(track));
  });
  $effect(() => {
    if (player.loaded && !np) loadDevices();
  });

  async function loadDevices() {
    try {
      devices = (await getDevices())?.devices ?? [];
    } catch {
      devices = [];
    }
  }

  function onKey(e: KeyboardEvent) {
    if (settingsOpen || (e.target as HTMLElement)?.closest('input, textarea, select, dialog')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      player.toggle();
    } else if (e.key === 'ArrowRight' && e.shiftKey) player.next();
    else if (e.key === 'ArrowLeft' && e.shiftKey) player.previous();
    else if (e.key === 'ArrowRight') player.seek(player.position() + 5000);
    else if (e.key === 'ArrowLeft') player.seek(Math.max(0, player.position() - 5000));
  }

  $effect(() => {
    document.title = np ? `${np.track.title} · ${artists}` : 'Verse';
  });
</script>

<svelte:window onkeydown={onKey} />

<am-lyrics-background class="bg" src={np?.coverUrl ?? '/icons/backdrop.png'}>
  {#if np}
    <div class="screen">
      <div class="art">
        <am-cover src={np.coverUrl} alt={np.albumName} loading="eager" crossorigin="anonymous"></am-cover>
      </div>

      <header class="meta">
        <am-cover class="thumb" src={np.coverSmallUrl ?? np.coverUrl} alt={np.albumName} loading="eager"></am-cover>
        <div class="titles">
          <h1 title={np.track.title}>{np.track.title}</h1>
          <p title={artists}>{artists}</p>
        </div>
        <div class="actions">
          <button class="round" aria-label="Lyrics source" title="Lyrics source" onclick={() => (sourceOpen = !sourceOpen)}>
            <Icon name="quote" />
          </button>
          <button class="round" aria-label="Settings" title="Settings" onclick={() => (settingsOpen = true)}>
            <Icon name="more" />
          </button>
        </div>
      </header>

      <section class="lyrics" aria-label="Lyrics">
        <Lyrics {player} controller={lyrics} track={np.track} />
      </section>

      <footer class="controls">
        <Controls {player} />
        {#if player.error}<p class="error" role="status">{player.error}</p>{/if}
      </footer>

      {#if sourceOpen}
        <SourceMenu controller={lyrics} track={np.track} onclose={() => (sourceOpen = false)} />
      {/if}
    </div>
  {:else}
    <div class="empty">
      {#if player.loaded}
        <Icon name="note" size={44} />
        <h1>Nothing playing</h1>
        <p>Start something on Spotify, on any device.</p>
        {#if devices?.length}
          <ul class="devices">
            {#each devices as d (d.id)}
              <li>
                <button disabled={!d.id} onclick={() => d.id && player.transfer(d.id)}>
                  <Icon name="speaker" />
                  <span>{d.name}</span>
                  <small>{d.is_active ? 'Active' : d.type}</small>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
        {#if player.error}<p class="error">{player.error}</p>{/if}
        <button class="link" onclick={() => (settingsOpen = true)}>Settings</button>
      {:else}
        <p>Connecting to Spotify…</p>
      {/if}
    </div>
  {/if}
</am-lyrics-background>

{#if settingsOpen}
  <Settings
    onclose={() => (settingsOpen = false)}
    onlogout={() => {
      player.stop();
      onlogout();
    }}
    onchange={() => lyrics.load(np?.track ?? null, true)}
  />
{/if}

<style>
  .bg {
    position: fixed;
    inset: 0;
    display: block;
  }

  /* Mobile: cover and title on top, lyrics in the middle, controls at the bottom. */
  .screen {
    position: relative;
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: 'meta' 'lyrics' 'controls';
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  .art {
    grid-area: art;
    display: none;
  }

  .meta {
    grid-area: meta;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 16px 20px 6px;
    min-width: 0;
  }
  .thumb {
    --am-cover-size: 56px;
    flex: none;
  }
  .titles {
    min-width: 0;
    flex: 1;
  }
  h1 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .titles p {
    margin: 2px 0 0;
    font-size: 15px;
    color: var(--fg-2);
    mix-blend-mode: plus-lighter;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .actions {
    display: flex;
    gap: 8px;
    flex: none;
  }
  .round {
    width: 34px;
    height: 34px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: var(--glass);
    cursor: pointer;
    mix-blend-mode: plus-lighter;
  }
  .round:hover {
    background: var(--glass-strong);
  }

  .lyrics {
    grid-area: lyrics;
    min-height: 0;
    position: relative;
  }

  .controls {
    grid-area: controls;
    padding: 4px 24px max(20px, env(safe-area-inset-bottom));
  }

  .error {
    margin: 6px 0 0;
    text-align: center;
    font-size: 13px;
    color: #ffb4a8;
  }

  /* Desktop: cover, progress and controls on the left, lyrics on the right. */
  @media (min-width: 820px) and (orientation: landscape) {
    .screen {
      --art: min(34vw, 52vh, 520px);
      grid-template-columns: minmax(380px, 0.85fr) minmax(0, 1.15fr);
      grid-template-rows: minmax(0, 1fr) auto auto auto minmax(0, 1fr);
      grid-template-areas: '. lyrics' 'art lyrics' 'meta lyrics' 'controls lyrics' '. lyrics';
      column-gap: clamp(24px, 4vw, 72px);
      padding-inline: clamp(24px, 5vw, 96px) clamp(8px, 2vw, 48px);
    }
    .art {
      display: block;
      justify-self: center;
    }
    .art am-cover {
      --am-cover-size: var(--art);
      box-shadow: 0 30px 80px rgb(0 0 0 / 0.35);
    }
    .meta,
    .controls {
      justify-self: center;
      width: var(--art);
      padding-inline: 0;
    }
    .meta {
      padding-top: 28px;
    }
    .thumb {
      display: none;
    }
    h1 {
      font-size: 20px;
    }
    .titles p {
      font-size: 18px;
    }
    .controls {
      padding-top: 8px;
      padding-bottom: 0;
    }
    .lyrics {
      padding-block: 4vh;
    }
  }

  .empty {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 24px;
    text-align: center;
    color: var(--fg-2);
  }
  .empty h1 {
    color: var(--fg);
    font-size: 24px;
    margin-top: 8px;
  }
  .empty p {
    margin: 0;
  }
  .devices {
    list-style: none;
    padding: 0;
    margin: 16px 0 0;
    display: grid;
    gap: 8px;
    width: min(360px, 100%);
  }
  .devices button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 0;
    border-radius: var(--radius);
    background: var(--glass);
    cursor: pointer;
    text-align: left;
  }
  .devices span {
    flex: 1;
    color: var(--fg);
  }
  .devices small {
    color: var(--fg-3);
  }
  .link {
    margin-top: 16px;
    border: 0;
    background: none;
    color: var(--fg-2);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
