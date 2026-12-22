<script lang="ts">
  import { mainChild, sideLines, type Node } from '../lib/study.ts';
  import MoveLine from './MoveLine.svelte';

  interface Props {
    start: Node | undefined;
    current: string;
    onpick: (n: Node) => void;
    depth?: number;
  }
  let { start, current, onpick, depth = 0 }: Props = $props();

  const nodes = $derived.by(() => {
    const out: Node[] = [];
    for (let n = start; n; n = mainChild(n)) out.push(n);
    return out;
  });

  function chipLabel(n: Node): string {
    if (n.label) return n.label;
    if (n.step.fen) return '◇';
    return '¶';
  }
</script>

<div class="line" class:nested={depth > 0}>
  {#each nodes as n (n.id)}
    <button
      class="mv"
      class:active={n.id === current}
      class:text={!n.label}
      class:quiz={!!n.step.quiz}
      title={n.label ? (n.step.quiz ? 'Question in the book' : '') : n.step.fen ? 'Diagram' : 'Notes'}
      onclick={() => onpick(n)}
    >
      {chipLabel(n)}
    </button>
    {#if n.parent && mainChild(n.parent) === n}
      {#each sideLines(n.parent) as side (side.id)}
        <div class="variation">
          <span class="vtitle">{side.lineTitle}</span>
          <MoveLine start={side} {current} {onpick} depth={depth + 1} />
        </div>
      {/each}
    {/if}
  {/each}
</div>

<style>
  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
  }
  .mv {
    border: none;
    background: transparent;
    border-radius: 8px;
    padding: 0.18em 0.5em;
    font-family: var(--font-mono);
    font-size: 0.88em;
    font-weight: 500;
    color: var(--text);
    transition: background-color 0.12s;
  }
  .mv:hover {
    background: var(--panel-alt);
  }
  .mv.text {
    color: var(--muted);
    padding: 0.18em 0.35em;
  }
  .mv.quiz::after {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--hl-peach);
    margin-left: 4px;
    vertical-align: middle;
  }
  .mv.active {
    background: var(--accent);
    color: var(--accent-text);
  }
  .variation {
    flex-basis: 100%;
    margin: 2px 0 4px 0.6rem;
    padding: 0.35rem 0.6rem;
    border-left: 3px solid color-mix(in srgb, var(--accent) 45%, transparent);
    background: color-mix(in srgb, var(--panel-alt) 60%, transparent);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  }
  .vtitle {
    display: block;
    font-size: 0.78em;
    color: var(--muted);
    font-weight: 600;
    margin-bottom: 2px;
  }
  .nested .mv {
    font-size: 0.84em;
  }
</style>
