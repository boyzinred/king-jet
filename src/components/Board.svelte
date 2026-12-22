<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chessground } from 'chessground';
  import type { Api } from 'chessground/api';
  import type { Key, Dests } from 'chessground/types';
  import type { DrawShape } from 'chessground/draw';
  import { Chess, type Square } from 'chess.js';
  import { parseShape } from '../lib/study.ts';
  import { pieceCss } from '../lib/pieces.ts';
  import type { Theme } from '../lib/theme.ts';
  import type { Shape } from '../lib/types.ts';

  interface Props {
    fen: string;
    orientation?: 'white' | 'black';
    lastMove?: [string, string];
    shapes?: Shape[];
    extraArrows?: { orig: string; dest: string; brush: string }[];
    movable?: 'white' | 'black' | 'both' | null;
    check?: boolean;
    theme: Theme;
    coords?: boolean;
    animation?: number;
    onmove?: (from: string, to: string) => void;
    /** Unique id so several boards can carry different piece styles. */
    scope?: string;
  }

  let {
    fen,
    orientation = 'white',
    lastMove,
    shapes = [],
    extraArrows = [],
    movable = null,
    check = false,
    theme,
    coords = true,
    animation = 220,
    onmove,
    scope = 'main',
  }: Props = $props();

  let el: HTMLDivElement;
  let cg: Api | undefined;

  function dests(f: string): Dests {
    const map: Dests = new Map();
    try {
      const chess = new Chess(f);
      for (const m of chess.moves({ verbose: true })) {
        const list = map.get(m.from as Key) ?? [];
        list.push(m.to as Key);
        map.set(m.from as Key, list);
      }
    } catch {
      /* static diagram */
    }
    return map;
  }

  function brushes() {
    const b = theme.brushes;
    const mk = (key: string, color: string) => ({ key, color, opacity: 0.88, lineWidth: 11 });
    return {
      peach: mk('peach', b.peach),
      mint: mk('mint', b.mint),
      rose: mk('rose', b.rose),
      sky: mk('sky', b.sky),
      butter: mk('butter', b.butter),
      green: mk('green', b.mint),
      red: mk('red', b.rose),
      blue: mk('blue', b.sky),
      yellow: mk('yellow', b.butter),
    };
  }

  function config() {
    const parsed = shapes.map(parseShape);
    const custom = new Map<Key, string>();
    const arrows: DrawShape[] = [];
    for (const s of parsed) {
      if (s.dest && s.dest !== s.orig) arrows.push({ orig: s.orig as Key, dest: s.dest as Key, brush: s.brush });
      else custom.set(s.orig as Key, `hl hl-${s.brush}`);
    }
    for (const a of extraArrows) arrows.push({ orig: a.orig as Key, dest: a.dest as Key, brush: a.brush });
    const turn = fen.split(' ')[1] === 'b' ? 'black' : 'white';
    return {
      fen,
      orientation,
      turnColor: turn as 'white' | 'black',
      lastMove: lastMove as Key[] | undefined,
      check: check ? (turn as 'white' | 'black') : false,
      coordinates: coords,
      animation: { enabled: animation > 0, duration: animation },
      highlight: { lastMove: true, check: true, custom },
      movable: {
        free: false,
        color: movable === null ? undefined : movable,
        dests: movable ? dests(fen) : new Map(),
        showDests: true,
      },
      draggable: { enabled: !!movable, showGhost: true },
      selectable: { enabled: !!movable },
      premovable: { enabled: false },
      drawable: { enabled: true, visible: true, brushes: brushes(), autoShapes: arrows },
    };
  }

  onMount(() => {
    cg = Chessground(el, {
      ...config(),
      events: {
        move: (from: Key, to: Key) => onmove?.(from, to),
      },
    });
  });

  onDestroy(() => cg?.destroy());

  $effect(() => {
    // Re-apply whenever any prop changes.
    const c = config();
    if (!cg) return;
    cg.set(c);
    cg.setAutoShapes(c.drawable.autoShapes);
  });

  const css = $derived(pieceCss(theme, `.kj-board[data-scope="${scope}"]`));
</script>

<svelte:head>
  {@html `<style data-pieces="${scope}">${css}</style>`}
</svelte:head>

<div class="kj-board" class:classic={theme.pieces.set === 'classic'} data-scope={scope}>
  <div class="cg-holder" bind:this={el}></div>
</div>

<style>
  .kj-board {
    width: 100%;
    aspect-ratio: 1;
    position: relative;
  }
  .cg-holder {
    width: 100%;
    height: 100%;
  }
</style>
