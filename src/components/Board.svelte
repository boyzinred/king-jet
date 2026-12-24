<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { Chessground } from 'chessground';
  import type { Api } from 'chessground/api';
  import type { Key, Dests } from 'chessground/types';
  import type { DrawShape } from 'chessground/draw';
  import { Chess, type Square } from 'chess.js';
  import { parseShape } from '../lib/study.ts';
  import { pieceCss, pieceImage } from '../lib/pieces.ts';
  import type { Theme } from '../lib/theme.ts';
  import type { Shape } from '../lib/types.ts';

  export interface GhostMove {
    id: string;
    from: string;
    to: string;
    role: 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
    color: 'white' | 'black';
    tint: string;
    tag?: string;
    dim?: boolean;
  }

  interface Props {
    fen: string;
    orientation?: 'white' | 'black';
    lastMove?: [string, string];
    shapes?: Shape[];
    extraArrows?: { orig: string; dest: string; brush: string }[];
    ghosts?: GhostMove[];
    movable?: 'white' | 'black' | 'both' | null;
    check?: boolean;
    theme: Theme;
    coords?: boolean;
    animation?: number;
    onmove?: (from: string, to: string) => void;
    /** Brief move feedback icon shown on a destination square. */
    badge?: { square: string; kind: 'right' | 'wrong' } | null;
    /** Unique id so several boards can carry different piece styles. */
    scope?: string;
  }

  let {
    fen,
    orientation = 'white',
    lastMove,
    shapes = [],
    extraArrows = [],
    ghosts = [],
    movable = null,
    check = false,
    theme,
    coords = true,
    animation = 220,
    onmove,
    badge = null,
    scope = 'main',
  }: Props = $props();

  let el: HTMLDivElement;
  let cg: Api | undefined;
  let overlayBox = $state<{ w: number; h: number } | null>(null);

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

  let ro: ResizeObserver | undefined;

  onMount(() => {
    cg = Chessground(el, {
      ...config(),
      events: {
        move: (from: Key, to: Key) => onmove?.(from, to),
      },
    });
    const syncOverlay = () => {
      const container = el.querySelector('cg-container') as HTMLElement | null;
      if (!container) return;
      const w = container.offsetWidth;
      const h = container.offsetHeight;
      if (w > 0 && h > 0) overlayBox = { w, h };
    };
    syncOverlay();
    ro = new ResizeObserver(syncOverlay);
    ro.observe(el);
    const container = el.querySelector('cg-container');
    if (container) ro.observe(container);
  });

  onDestroy(() => {
    ro?.disconnect();
    cg?.destroy();
  });

  $effect(() => {
    // Re-apply whenever any prop changes.
    const c = config();
    if (!cg) return;
    cg.set(c);
    cg.setAutoShapes(c.drawable.autoShapes);
  });

  const css = $derived(pieceCss(theme, `.kj-board[data-scope="${scope}"]`));

  function squareGrid(sq: string): { col: number; row: number } | null {
    if (!sq || sq.length < 2) return null;
    const file = sq.charCodeAt(0) - 97;
    const rank = parseInt(sq[1], 10) - 1;
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    return {
      col: orientation === 'white' ? file : 7 - file,
      row: orientation === 'white' ? 7 - rank : rank,
    };
  }

  const badgePos = $derived.by(() => {
    if (!badge) return null;
    const g = squareGrid(badge.square);
    return g ? { left: g.col * 12.5, top: g.row * 12.5 } : null;
  });

  const ghostItems = $derived.by(() => {
    const out: {
      g: GhostMove;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      tipX: number;
      tipY: number;
      left: number;
      top: number;
      angle: number;
    }[] = [];
    // Draw dimmed ghosts first so active/hovered ghosts sit cleanly on top.
    const sorted = [...ghosts].sort((a, b) => Number(!!b.dim) - Number(!!a.dim));
    for (const g of sorted) {
      const f = squareGrid(g.from);
      const t = squareGrid(g.to);
      if (!f || !t) continue;
      const fromX = f.col * 100 + 50;
      const fromY = f.row * 100 + 50;
      const toX = t.col * 100 + 50;
      const toY = t.row * 100 + 50;
      const dx = toX - fromX;
      const dy = toY - fromY;
      const len = Math.hypot(dx, dy) || 1;
      // Shorten the arrow slightly so it stops near the edge of the ghost piece.
      const trim = Math.min(28, len * 0.35);
      const tipX = toX - (dx / len) * trim;
      const tipY = toY - (dy / len) * trim;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      out.push({ g, fromX, fromY, toX, toY, tipX, tipY, left: t.col * 12.5, top: t.row * 12.5, angle });
    }
    return out;
  });
</script>

<svelte:head>
  {@html `<style data-pieces="${scope}">${css}</style>`}
</svelte:head>

<div class="kj-board" class:classic={theme.pieces.set === 'classic'} data-scope={scope}>
  <div class="cg-holder" bind:this={el}></div>
  {#if ghostItems.length || (badge && badgePos)}
    <div
      class="board-overlay"
      style={overlayBox ? `width: ${overlayBox.w}px; height: ${overlayBox.h}px;` : ''}
      aria-hidden="true"
    >
      {#if ghostItems.length}
        <svg class="ghost-arrows" viewBox="0 0 800 800">
          {#each ghostItems as item (item.g.id)}
            <g style="color: {item.g.tint}; opacity: {item.g.dim ? 0.16 : 0.72}">
              <line
                x1={item.fromX}
                y1={item.fromY}
                x2={item.tipX}
                y2={item.tipY}
                stroke="currentColor"
                stroke-width="10"
                stroke-linecap="round"
                stroke-dasharray="16 12"
              />
              <polygon
                points="0,-13 24,0 0,13"
                fill="currentColor"
                transform="translate({item.tipX} {item.tipY}) rotate({item.angle}) translate(-6 0)"
              />
            </g>
          {/each}
        </svg>
        {#each ghostItems as item (item.g.id)}
          <div
            class="ghost-sq"
            class:dim={item.g.dim}
            style="left: {item.left}%; top: {item.top}%; --ghost-tint: {item.g.tint}"
          >
            <span class="ghost-ring"></span>
            <span class="ghost-piece" style="background-image: {pieceImage(theme, item.g.role, item.g.color)}"></span>
            {#if item.g.tag}
              <span class="ghost-tag">{item.g.tag}</span>
            {/if}
          </div>
        {/each}
      {/if}
      {#if badge && badgePos}
        <div class="sq-overlay" style="left: {badgePos.left}%; top: {badgePos.top}%;">
          <span class="move-badge {badge.kind}">
            {#if badge.kind === 'right'}
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
              </svg>
            {:else}
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round">
                <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" />
              </svg>
            {/if}
          </span>
        </div>
      {/if}
    </div>
  {/if}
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
  .board-overlay {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 14;
  }
  .ghost-arrows {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
  }
  .ghost-sq {
    position: absolute;
    width: 12.5%;
    height: 12.5%;
    pointer-events: none;
    z-index: 2;
    transition: opacity 0.14s ease;
  }
  .ghost-sq.dim {
    opacity: 0.25;
  }
  .ghost-ring {
    position: absolute;
    inset: 5%;
    border-radius: 16%;
    border: 2px dashed var(--ghost-tint);
    background: color-mix(in srgb, var(--ghost-tint) 12%, transparent);
    opacity: 0.78;
  }
  .ghost-piece {
    position: absolute;
    inset: 4%;
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center;
    opacity: 0.56;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.18));
  }
  .ghost-tag {
    position: absolute;
    right: 3px;
    bottom: 3px;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--ghost-tint);
    color: #ffffff;
    font-family: var(--font-body);
    font-size: 10px;
    font-weight: 700;
    line-height: 17px;
    text-align: center;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
  }
  .sq-overlay {
    position: absolute;
    width: 12.5%;
    height: 12.5%;
    pointer-events: none;
    z-index: 20;
  }
  .move-badge {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 34%;
    height: 34%;
    min-width: 18px;
    min-height: 18px;
    max-width: 28px;
    max-height: 28px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.24);
    animation: badge-pop 0.14s ease-out both;
  }
  .move-badge.right {
    background: color-mix(in srgb, var(--hl-mint) 72%, #1d8348);
  }
  .move-badge.wrong {
    background: color-mix(in srgb, var(--hl-rose) 72%, #c0392b);
  }
  .move-badge svg {
    width: 62%;
    height: 62%;
    display: block;
  }
  @keyframes badge-pop {
    from {
      opacity: 0;
      transform: scale(0.5);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .move-badge {
      animation: none;
    }
  }
</style>
