<script lang="ts">
  // UIActivityIndicatorView: eight spokes, the bright one going round.
  let { size = 20 }: { size?: number } = $props();
</script>

<span class="spinner" style:--size="{size}px" aria-hidden="true">
  {#each Array(8) as _, i (i)}<span style:--i={i}></span>{/each}
</span>

<style>
  .spinner {
    position: relative;
    display: inline-block;
    width: var(--size);
    height: var(--size);
    flex: none;
  }
  span span {
    position: absolute;
    left: calc(50% - var(--size) * 0.045);
    top: 0;
    width: calc(var(--size) * 0.09);
    height: calc(var(--size) * 0.28);
    border-radius: 999px;
    background: currentColor;
    transform-origin: 50% calc(var(--size) / 2);
    transform: rotate(calc(var(--i) * 45deg));
    opacity: 0.25;
    animation: spoke 0.8s steps(1, end) infinite;
    animation-delay: calc(var(--i) * 0.1s - 0.8s);
  }
  @keyframes spoke {
    0% {
      opacity: 1;
    }
    12.5% {
      opacity: 0.8;
    }
    25% {
      opacity: 0.6;
    }
    37.5% {
      opacity: 0.45;
    }
    50% {
      opacity: 0.3;
    }
  }
</style>
