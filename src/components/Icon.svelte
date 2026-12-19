<script lang="ts" module>
  export type IconName =
    | 'quote'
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
    <!-- quote.bubble.fill: a solid bubble with two closing quotes (”) cut out. -->
    <path
      fill="currentColor"
      stroke="none"
      fill-rule="evenodd"
      d="M12 3.5C17.25 3.5 21 6.8 21 10.75S17.25 18 12 18C10.9 18 9.85 17.85 8.9 17.55C7.7 18.6 5.9 19.5 4.2 19.7C3.85 19.75 3.65 19.35 3.9 19.1C4.75 18.25 5.35 17.2 5.55 16.15C3.95 14.85 3 12.9 3 10.75C3 6.8 6.75 3.5 12 3.5Z
         M9.35 7.7A1.6 1.6 0 0 1 10.95 9.3C10.95 12.1 9.59 13.38 7.83 13.78C8.71 12.9 9.27 11.94 9.35 10.9A1.6 1.6 0 0 1 9.35 7.7Z
         M14.65 7.7A1.6 1.6 0 0 1 16.25 9.3C16.25 12.1 14.89 13.38 13.13 13.78C14.01 12.9 14.57 11.94 14.65 10.9A1.6 1.6 0 0 1 14.65 7.7Z"
    />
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
