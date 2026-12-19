<script lang="ts">
  // UISwitch: 51 × 31 pt, green when on. While held, the knob stretches toward
  // the side it will move to; on release it springs across.
  let { checked, label, onchange }: { checked: boolean; label: string; onchange: () => void } = $props();
</script>

<label class="switch">
  <input type="checkbox" role="switch" {checked} aria-label={label} {onchange} />
  <span class="track" aria-hidden="true"><span class="knob"></span></span>
</label>

<style>
  .switch {
    position: relative;
    display: inline-block;
    flex: none;
    width: 51px;
    height: 31px;
    cursor: pointer;
    -webkit-user-select: none;
    user-select: none;
  }
  input {
    position: absolute;
    inset: 0;
    z-index: 1;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .track {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: var(--fill-2);
    transition: background-color 0.25s ease;
  }
  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 27px;
    height: 27px;
    border-radius: 999px;
    background: #fff;
    box-shadow:
      0 3px 8px rgb(0 0 0 / 0.15),
      0 3px 1px rgb(0 0 0 / 0.06);
    transition:
      transform var(--spring-bouncy-ms) var(--spring-bouncy),
      width 0.22s ease;
  }
  input:checked + .track {
    background: var(--green);
  }
  input:checked + .track .knob {
    transform: translateX(20px);
  }
  input:active + .track .knob {
    width: 33px;
  }
  input:checked:active + .track .knob {
    transform: translateX(14px);
  }
  input:focus-visible + .track {
    outline: 2px solid rgb(255 255 255 / 0.75);
    outline-offset: 2px;
  }
</style>
