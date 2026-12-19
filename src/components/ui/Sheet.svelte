<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { reducedMotion, springs } from '../../lib/motion.ts';

  // A modal sheet. On a phone it rises from the bottom edge, the screen behind
  // sinks back, and it can be pulled down to dismiss by its top bar. Wider
  // screens get a centred form sheet that scales in.
  //
  // The content calls `close()` (given to the snippet) to animate out; `onclose`
  // runs once it has gone. Mark the area that pulls the sheet with
  // `data-sheet-drag` (the navigation bar).
  let { label, onclose, children }: { label: string; onclose: () => void; children: Snippet<[() => void]> } = $props();

  let dialog: HTMLDialogElement;
  let panel: HTMLElement;
  let closing = false;
  const compact = () => matchMedia('(max-width: 600px)').matches;
  const root = document.documentElement;

  onMount(() => {
    dialog.showModal();
    root.dataset.sheet = 'open';
    if (!reducedMotion()) {
      const s = springs.sheet;
      if (compact()) panel.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: s.ms, easing: s.css });
      else
        panel.animate(
          [
            { transform: 'translateY(24px) scale(0.94)', opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: s.ms, easing: s.css },
        );
      backdrop(0, 1, 260);
    }
    return () => {
      if (root.dataset.sheet) delete root.dataset.sheet;
    };
  });

  function backdrop(from: number, to: number, duration: number) {
    try {
      dialog.animate([{ opacity: from }, { opacity: to }], { duration, pseudoElement: '::backdrop', fill: 'forwards' });
    } catch {
      /* ::backdrop animations unsupported: it just appears */
    }
  }

  async function close(fromY = 0) {
    if (closing) return;
    closing = true;
    delete root.dataset.sheet;
    if (!reducedMotion()) {
      const easing = 'cubic-bezier(0.32, 0.72, 0, 1)';
      backdrop(1, 0, 300);
      const anim = compact()
        ? panel.animate([{ transform: `translateY(${fromY}px)` }, { transform: `translateY(${panel.offsetHeight + 20}px)` }], {
            duration: 380,
            easing,
            fill: 'forwards',
          })
        : panel.animate(
            [
              { transform: 'none', opacity: 1 },
              { transform: 'scale(0.96)', opacity: 0 },
            ],
            { duration: 200, easing: 'ease-in', fill: 'forwards' },
          );
      await anim.finished.catch(() => {});
    }
    dialog.close();
  }

  // Pull to dismiss.
  let drag: { id: number; y0: number; t0: number; y: number; v: number; t: number } | null = null;

  function down(e: PointerEvent) {
    if (!compact() || closing || e.button !== 0) return;
    if (!(e.target as Element).closest('[data-sheet-drag]') || (e.target as Element).closest('button, input, a, label')) return;
    drag = { id: e.pointerId, y0: e.clientY, t0: e.timeStamp, y: 0, v: 0, t: e.timeStamp };
    panel.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const raw = e.clientY - drag.y0;
    // Downward 1 : 1; upward with growing resistance.
    const y = raw >= 0 ? raw : -Math.sqrt(-raw) * 2;
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.v = 0.8 * ((y - drag.y) / dt) + 0.2 * drag.v;
    drag.y = y;
    drag.t = e.timeStamp;
    panel.style.transform = `translateY(${y}px)`;
  }

  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const { y, v } = drag;
    drag = null;
    panel.style.transform = '';
    if (y > panel.offsetHeight * 0.3 || (v > 0.5 && y > 10)) close(y);
    else if (y !== 0) {
      const s = springs.bouncy;
      panel.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: s.ms, easing: s.css });
    }
  }
</script>

<dialog
  bind:this={dialog}
  aria-label={label}
  oncancel={(e) => (e.preventDefault(), close())}
  onclose={onclose}
  onclick={(e) => e.target === dialog && close()}
>
  <div class="panel" bind:this={panel} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="presentation">
    <div class="grabber" data-sheet-drag aria-hidden="true"></div>
    {@render children(() => close())}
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
    width: min(600px, calc(100vw - 48px));
    height: min(88dvh, 820px);
    margin: auto;
    overflow: visible;
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }
  .panel {
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 20px;
    background: var(--grouped);
    box-shadow:
      0 0 0 0.5px rgb(255 255 255 / 0.08),
      0 40px 100px rgb(0 0 0 / 0.55);
    touch-action: pan-y;
  }
  .grabber {
    display: none;
  }

  @media (max-width: 600px) {
    dialog {
      width: 100vw;
      height: calc(100dvh - env(safe-area-inset-top) - 18px);
      margin: auto 0 0;
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 0.3);
    }
    .panel {
      border-radius: 12px 12px 0 0;
      box-shadow: 0 -0.5px 0 rgb(255 255 255 / 0.08);
    }
    .grabber {
      display: block;
      position: absolute;
      z-index: 2;
      top: 5px;
      left: calc(50% - 18px);
      width: 36px;
      height: 5px;
      border-radius: 999px;
      background: var(--fill);
    }
  }
</style>
