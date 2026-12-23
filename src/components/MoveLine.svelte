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

  const pos = $derived(nodes.findIndex((n) => n.id === current));

  function chipLabel(n: Node, i: number): string {
    if (n.label) return n.label;
    if (n.step.fen) return `◇ ${i + 1}`;
    return String(i + 1);
  }

  function excerpt(n: Node): string {
    const t = (n.step.text ?? n.step.note ?? n.step.rule ?? '').replace(/\s+/g, ' ').trim();
    return t.length > 90 ? t.slice(0, 88).trimEnd() + '…' : t;
  }

  function chipTitle(n: Node, i: number): string {
    if (n.label) return n.step.quiz ? 'Question in the book' : '';
    const kind = n.step.fen ? 'Diagram' : 'Notes';
    const ex = excerpt(n);
    return `Step ${i + 1} · ${kind}${ex ? ` — ${ex}` : ''}`;
  }
</script>

{#if depth === 0 && nodes.length}
  <div class="progress">
    <span>{pos >= 0 ? `Step ${pos + 1} of ${nodes.length}` : `${nodes.length} steps`}</span>
    <span class="bar"><span style="width: {((pos + 1) / nodes.length) * 100}%"></span></span>
  </div>
{/if}
<div class="line" class:nested={depth > 0}>
  {#each nodes as n, i (n.id)}
    <button
      class="mv"
      class:active={n.id === current}
      class:text={!n.label}
      class:quiz={!!n.step.quiz}
      class:done={pos >= 0 && i < pos}
      title={chipTitle(n, i)}
      onclick={() => onpick(n)}
    >
      {chipLabel(n, i)}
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
    min-width: 1.9em;
    padding: 0.18em 0.45em;
    background: color-mix(in srgb, var(--panel-alt) 70%, transparent);
  }
  .mv.text.done {
    color: var(--text);
  }
  .progress {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 0.5rem;
    font-size: 0.78em;
    font-weight: 600;
    color: var(--muted);
  }
  .bar {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--panel-alt);
    overflow: hidden;
  }
  .bar > span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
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
