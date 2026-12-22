<script lang="ts">
  import { whiteShare, formatEval, type Evaluation } from '../lib/engine.ts';

  let { evaluation, orientation = 'white' }: { evaluation: Evaluation | null; orientation?: 'white' | 'black' } = $props();
  const share = $derived(whiteShare(evaluation));
  const label = $derived(formatEval(evaluation));
</script>

<div class="bar" class:flip={orientation === 'black'} title="Engine evaluation: {label}">
  <div class="white" style="height: {share * 100}%"></div>
  <span class="val" class:top={(orientation === 'white') === share < 0.5}>{label}</span>
</div>

<style>
  .bar {
    position: relative;
    width: 14px;
    border-radius: 999px;
    background: var(--pieces-dark, color-mix(in srgb, var(--text) 70%, var(--board-dark)));
    overflow: hidden;
    display: flex;
    flex-direction: column-reverse;
    align-self: stretch;
    flex-shrink: 0;
  }
  .bar.flip {
    flex-direction: column;
  }
  .white {
    background: color-mix(in srgb, #fff 92%, var(--board-light));
    transition: height 0.45s cubic-bezier(0.3, 0.7, 0.3, 1);
  }
  .val {
    position: absolute;
    left: 50%;
    transform: translateX(-50%) rotate(-90deg);
    bottom: 22px;
    font-size: 9px;
    font-weight: 700;
    font-family: var(--font-mono);
    color: color-mix(in srgb, var(--text) 80%, transparent);
    white-space: nowrap;
    mix-blend-mode: difference;
    color: #fff;
  }
  .val.top {
    bottom: auto;
    top: 22px;
  }
</style>
