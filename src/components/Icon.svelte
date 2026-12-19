<script lang="ts" module>
  export type IconName =
    | 'quote'
    | 'quote-fill'
    | 'more'
    | 'note'
    | 'speaker'
    | 'computer'
    | 'phone'
    | 'tablet'
    | 'tv'
    | 'close'
    | 'up'
    | 'down'
    | 'back'
    | 'forward'
    | 'check'
    | 'grip'
    | 'refresh';
</script>

<script lang="ts">
  // Drawn after the SF Symbols the iOS apps use: quote.bubble, ellipsis,
  // music.note, chevron.*, line.3.horizontal, checkmark, arrow.clockwise…
  let { name, size = 18, weight = 2 }: { name: IconName; size?: number; weight?: number } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={weight}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if name === 'quote'}
    <!-- quote.bubble: a rounded-rectangle bubble, its tail dropping from the
         lower left, around two closing quotes (”). -->
    <path d="M5 2.6H19A3 3 0 0 1 22 5.6V14.93A3 3 0 0 1 19 17.93H11.3L7.9 20.95C7.35 21.45 6.65 21.15 6.65 20.4V17.93H5A3 3 0 0 1 2 14.93V5.6A3 3 0 0 1 5 2.6Z" />
    <path fill="currentColor" stroke="none" d="M9.35 7.85A1.6 1.6 0 0 1 10.95 9.45C10.95 11.77 9.75 12.81 8.47 13C7.94 13.07 7.78 12.43 8.2 12.22C8.95 11.88 9.51 11.45 9.83 10.98A1.6 1.6 0 1 1 9.35 7.85ZM14.65 7.85A1.6 1.6 0 0 1 16.25 9.45C16.25 11.77 15.05 12.81 13.77 13C13.24 13.07 13.08 12.43 13.5 12.22C14.25 11.88 14.81 11.45 15.13 10.98A1.6 1.6 0 1 1 14.65 7.85Z" />
  {:else if name === 'quote-fill'}
    <!-- quote.bubble.fill: the same bubble, solid, with the quotes cut out. -->
    <path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 2.6H19A3 3 0 0 1 22 5.6V14.93A3 3 0 0 1 19 17.93H11.3L7.9 20.95C7.35 21.45 6.65 21.15 6.65 20.4V17.93H5A3 3 0 0 1 2 14.93V5.6A3 3 0 0 1 5 2.6ZM9.35 7.85A1.6 1.6 0 0 1 10.95 9.45C10.95 11.77 9.75 12.81 8.47 13C7.94 13.07 7.78 12.43 8.2 12.22C8.95 11.88 9.51 11.45 9.83 10.98A1.6 1.6 0 1 1 9.35 7.85ZM14.65 7.85A1.6 1.6 0 0 1 16.25 9.45C16.25 11.77 15.05 12.81 13.77 13C13.24 13.07 13.08 12.43 13.5 12.22C14.25 11.88 14.81 11.45 15.13 10.98A1.6 1.6 0 1 1 14.65 7.85Z" />
  {:else if name === 'more'}
    <circle cx="5.5" cy="12" r="1.9" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.9" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="12" r="1.9" fill="currentColor" stroke="none" />
  {:else if name === 'note'}
    <path d="M9 17.5V5.2l11-2.2v12" />
    <ellipse cx="6.2" cy="17.6" rx="2.9" ry="2.5" fill="currentColor" stroke="none" />
    <ellipse cx="17.2" cy="15.2" rx="2.9" ry="2.5" fill="currentColor" stroke="none" />
  {:else if name === 'speaker'}
    <rect x="5.5" y="2.5" width="13" height="19" rx="3" />
    <circle cx="12" cy="14.5" r="3.4" />
    <circle cx="12" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
  {:else if name === 'computer'}
    <rect x="4" y="4.5" width="16" height="11" rx="1.6" />
    <path d="M2 19h20" />
  {:else if name === 'phone'}
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.6" />
    <path d="M10.5 5h3" />
  {:else if name === 'tablet'}
    <rect x="4.5" y="2.5" width="15" height="19" rx="2.4" />
    <path d="M10.5 18.5h3" />
  {:else if name === 'tv'}
    <rect x="2.5" y="4" width="19" height="12.5" rx="1.8" />
    <path d="M8 20h8" />
  {:else if name === 'close'}
    <path d="M7 7l10 10M17 7 7 17" />
  {:else if name === 'up'}
    <path d="M6 15l6-6 6 6" />
  {:else if name === 'down'}
    <path d="M6 9l6 6 6-6" />
  {:else if name === 'back'}
    <path d="M15 4.5 7.5 12l7.5 7.5" />
  {:else if name === 'forward'}
    <path d="M9 5l7 7-7 7" />
  {:else if name === 'check'}
    <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
  {:else if name === 'grip'}
    <path d="M4 7.5h16M4 12h16M4 16.5h16" />
  {:else if name === 'refresh'}
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M18.5 3.5v4.2h-4.2" />
  {/if}
</svg>
