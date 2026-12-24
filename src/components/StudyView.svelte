<script lang="ts">
  import { app } from '../lib/app.svelte.ts';
  import { sideLines, mainChild, type Node } from '../lib/study.ts';
  import { SvelteSet } from 'svelte/reactivity';
  import { md } from '../lib/md.ts';
  import { describeEval } from '../lib/engine.ts';
  import { Chess, type Square } from 'chess.js';
  import Board, { type GhostMove } from './Board.svelte';
  import EvalBar from './EvalBar.svelte';
  import MoveLine from './MoveLine.svelte';
  import Review from './Review.svelte';

  const node = $derived(app.node);
  const next = $derived(app.next);
  const section = $derived(app.section);
  const lesson = $derived(app.lesson);
  const pendingQuestion = $derived(app.mode === 'watch' && app.quiz && next && app.quiz.nodeId === next.id && !app.revealed.has(next.id));
  const playPrompt = $derived(app.mode === 'play' && app.awaitingUserMove);
  const lineStart = $derived.by(() => {
    let n: Node | null | undefined = node;
    while (n && !n.lineTitle) n = n.parent;
    return n;
  });
  const alternatives = $derived.by(() => {
    if (!node) return [];
    const before =
      node.parent && mainChild(node.parent) === node
        ? sideLines(node.parent).filter((s) => s.lineFrom === 'before')
        : [];
    const after = playPrompt ? [] : sideLines(node).filter((s) => s.lineFrom === 'after');
    const all = [...before, ...after];
    if (!playPrompt) return all;
    // On the user's turn in Your-move mode, only show alternatives for the opponent's previous move.
    return all.filter((s) => {
      const turnBefore = s.parent?.fen.split(' ')[1];
      return !!turnBefore && turnBefore !== app.userColor;
    });
  });
  const showShapes = $derived(app.mode !== 'explore' || (app.explore?.moves.length ?? 0) === 0);

  const SIDE_TINTS = ['var(--accent)', 'var(--hl-sky)', 'var(--hl-peach)', 'var(--hl-mint)', 'var(--hl-butter)'];
  const ROLE_MAP: Record<string, GhostMove['role']> = {
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king',
  };
  let hoveredLineId = $state<string | null>(null);
  const hiddenLineIds = new SvelteSet<string>();
  $effect(() => {
    void app.nodeId;
    hoveredLineId = null;
    hiddenLineIds.clear();
  });

  function isLineVisible(id: string): boolean {
    return app.prefs.showSideLines && !hiddenLineIds.has(id);
  }

  const anyGhostOn = $derived(app.prefs.showSideLines && alternatives.some((a) => !hiddenLineIds.has(a.id)));
  const allGhostsOn = $derived(app.prefs.showSideLines && alternatives.every((a) => !hiddenLineIds.has(a.id)));

  function toggleAllGhosts() {
    if (anyGhostOn) {
      app.setPref('showSideLines', false);
    } else {
      hiddenLineIds.clear();
      app.setPref('showSideLines', true);
    }
  }

  function toggleLineGhost(id: string) {
    if (!app.prefs.showSideLines) {
      hiddenLineIds.clear();
      for (const alt of alternatives) {
        if (alt.id !== id) hiddenLineIds.add(alt.id);
      }
      app.setPref('showSideLines', true);
      return;
    }
    if (hiddenLineIds.has(id)) {
      hiddenLineIds.delete(id);
    } else {
      hiddenLineIds.add(id);
    }
  }

  const ghostMoves = $derived.by((): GhostMove[] => {
    if ((app.mode !== 'watch' && app.mode !== 'play') || !app.prefs.showSideLines || !alternatives.length || app.wrongFlash) {
      return [];
    }
    const activeId = hoveredLineId && isLineVisible(hoveredLineId) ? hoveredLineId : null;
    const out: GhostMove[] = [];
    alternatives.forEach((alt, i) => {
      if (!isLineVisible(alt.id)) return;
      const tint = SIDE_TINTS[i % SIDE_TINTS.length];
      const isDim = !!activeId && alt.id !== activeId;
      // When hovering an enabled side line, also preview its follow-up moves (up to 3 plies).
      const chain: Node[] = [];
      if (activeId === alt.id) {
        for (let cur: Node | undefined = alt; cur && chain.length < 3; cur = mainChild(cur)) {
          if (cur.lastMove) chain.push(cur);
        }
      } else if (alt.lastMove) {
        chain.push(alt);
      }
      chain.forEach((stepNode, stepIdx) => {
        if (!stepNode.lastMove) return;
        const [from, to] = stepNode.lastMove;
        let piece;
        try {
          piece = new Chess(stepNode.fen).get(to as Square);
        } catch {
          return;
        }
        if (!piece) return;
        const role = ROLE_MAP[piece.type];
        if (!role) return;
        const tag =
          activeId === alt.id && chain.length > 1
            ? String(stepIdx + 1)
            : alternatives.length > 1
              ? String(i + 1)
              : undefined;
        out.push({
          id: `${alt.id}-${stepNode.id}`,
          from,
          to,
          role,
          color: piece.color === 'w' ? 'white' : 'black',
          tint,
          tag,
          dim: isDim,
        });
      });
    });
    return out;
  });

  // Engine suggestion arrow in explore mode.
  const engineArrow = $derived.by(() => {
    if (app.mode !== 'explore' || !app.prefs.showArrowsInExplore || app.explore?.thinking) return [];
    const uci = app.evaluation?.pv?.[0];
    if (!uci || app.evaluation?.fen !== app.boardFen) return [];
    return [{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'sky' }];
  });
  const engineSan = $derived.by(() => {
    const uci = app.evaluation?.pv?.[0];
    if (!uci || app.evaluation?.fen !== app.boardFen) return null;
    try {
      return new Chess(app.boardFen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }).san;
    } catch {
      return null;
    }
  });
  const sideToMove = $derived(app.boardFen.split(' ')[1] === 'w' ? 'White' : 'Black');
  let boardHeight = $state(0);
  let stepEl = $state<HTMLElement | undefined>(undefined);
  $effect(() => {
    void app.nodeId;
    if (stepEl) stepEl.scrollTop = 0;
  });
  const playableSide = $derived(app.userColor === 'w' ? 'White' : 'Black');
  const opponentSide = $derived(app.userColor === 'w' ? 'Black' : 'White');
  const moveLineStart = $derived(app.root && (app.root.step.text ? app.root : mainChild(app.root)));
  const mainNodes = $derived.by(() => {
    const out: Node[] = [];
    for (let n = moveLineStart; n; n = mainChild(n)) out.push(n);
    return out;
  });
  const mainPos = $derived(mainNodes.findIndex((n) => n.id === app.nodeId));
  const isLastSection = $derived(app.sectionList.at(-1)?.section.id === app.sectionId);
  const atEnd = $derived(!!node && !mainChild(node));
  const playTurnLabel = $derived.by(() => {
    if (app.isPlaySteppedBack) return 'Reviewing';
    if (playPrompt) return 'Your turn';
    if (atEnd) return 'Done';
    if (!next) return '';
    return sideToMove === opponentSide ? `${opponentSide}’s move` : 'Book move';
  });

  function onKey(e: KeyboardEvent) {
    if (app.view !== 'study' || app.settingsOpen || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
    if (e.key === 'Enter' && app.mode === 'play' && !app.awaitingUserMove && (app.isPlaySteppedBack || next)) {
      app.continuePlay();
      e.preventDefault();
    }
    else if (e.key === 'ArrowRight') { app.forward(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { app.back(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'Home') { app.toStart(); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 'End') { app.toEnd(); e.preventDefault(); }
    else if (e.key === 'f') app.flipped = !app.flipped;
    else if (e.key === '1') app.setMode('watch');
    else if (e.key === '2') app.setMode('play');
    else if (e.key === '3') app.setMode('explore');
  }
</script>

<svelte:window onkeydown={onKey} />

{#if section?.kind === 'review' && section.review && lesson}
  <Review {lesson} review={section.review} />
{:else if section && node}
  <div class="study">
    <div class="board-col">
      <div class="board-wrap" style="--board-size: {app.prefs.boardSize}" bind:clientHeight={boardHeight}>
        {#if app.prefs.showEval || app.mode === 'explore'}
          <EvalBar evaluation={node.staticPos && app.mode !== 'explore' ? null : app.evaluation} orientation={app.orientation} />
        {/if}
        <div class="board-box">
          <Board
            fen={app.boardFen}
            orientation={app.orientation}
            lastMove={app.boardLastMove}
            shapes={showShapes && !app.wrongFlash ? (node.step.shapes ?? []) : []}
            extraArrows={engineArrow}
            ghosts={ghostMoves}
            movable={app.movableColor}
            check={app.mode === 'explore' ? false : node.check}
            theme={app.theme}
            coords={app.prefs.coords}
            animation={app.prefs.animation}
            badge={app.moveBadge}
            onmove={(f, t) => app.onBoardMove(f, t)}
          />
        </div>
      </div>
      <div class="controls">
        <button class="btn icon ghost" title="Start (↑)" onclick={() => app.toStart()} disabled={!app.canToStart}>⏮</button>
        <button class="btn icon" title={app.mode === 'explore' && (app.explore?.moves.length ?? 0) > 0 ? 'Undo (←)' : 'Back (←)'} onclick={() => app.back()} disabled={!app.canBack}>◀</button>
        <button class="btn icon primary" title="Forward (→)" onclick={() => app.forward()} disabled={!app.canForward}>▶</button>
        <button class="btn icon ghost" title={app.mode === 'play' ? 'Current position (↓)' : 'End (↓)'} onclick={() => app.toEnd()} disabled={!app.canToEnd}>⏭</button>
        <span class="sep"></span>
        <button class="btn icon ghost" title="Flip board (f)" onclick={() => (app.flipped = !app.flipped)}>⇅</button>
      </div>
      {#if app.prefs.showEval || app.mode === 'explore'}
        <p class="eval-text muted">
          {#if node.staticPos && app.mode !== 'explore'}
            Diagram — no engine evaluation.
          {:else}
            {describeEval(app.evaluation)}
            {#if app.evaluation}<span class="chip">depth {app.evaluation.depth}</span>{/if}
          {/if}
        </p>
      {/if}
    </div>

    <aside class="panel" style={boardHeight ? `--board-h: ${boardHeight}px` : ''}>
      <header class="head">
        <p class="eyebrow">Lesson {lesson?.number} · {lesson?.title}</p>
        <h2>{section.title}</h2>
      </header>

      <div class="segmented modes" role="tablist">
        <button class:active={app.mode === 'watch'} onclick={() => app.setMode('watch')} title="Step through the book (1)">Watch</button>
        <button class:active={app.mode === 'play'} onclick={() => app.setMode('play')} title="Find the book's moves yourself (2)">Your move</button>
        <button class:active={app.mode === 'explore'} onclick={() => app.setMode('explore')} disabled={node.staticPos} title="Play your own moves against the engine (3)">What if?</button>
      </div>

      {#if app.mode === 'play'}
        <section class="card play-status" aria-label="Your move status">
          <div class="play-side">
            <span
              class="side-dot"
              style="background: {app.userColor === 'w' ? app.theme.pieces.light : app.theme.pieces.dark}; border-color: {app.userColor === 'w' ? app.theme.pieces.lightStroke : app.theme.pieces.darkStroke}"
              aria-hidden="true"
            ></span>
            <span>Playing as <strong>{playableSide}</strong></span>
            {#if playTurnLabel}
              <span class="chip" class:active-turn={playPrompt}>{playTurnLabel}</span>
            {/if}
          </div>
          {#if mainNodes.length}
            <div class="progress">
              <span>{mainPos >= 0 ? `Step ${mainPos + 1} of ${mainNodes.length}` : `${mainNodes.length} steps`}</span>
              <span class="bar"><span style="width: {((mainPos + 1) / mainNodes.length) * 100}%"></span></span>
            </div>
          {/if}
        </section>
      {:else}
        <section class="card moves">
          <MoveLine start={moveLineStart} current={app.nodeId} onpick={(n) => app.goTo(n)} />
        </section>
      {/if}

      {#if app.mode === 'explore' && app.explore}
        <section class="card explore">
          <h3>What if…?</h3>
          <p>Play any move on the board{app.prefs.autoReply ? ' — the engine answers for the other side' : ''}. Watch the bar to see who the change favours.</p>
          {#if app.explore.moves.length}
            <p class="explore-moves">
              {#each app.explore.moves as m, i}<span class="san">{m.san}</span>{i < app.explore.moves.length - 1 ? ' ' : ''}{/each}
            </p>
          {/if}
          {#if app.explore.thinking}<p class="muted">Engine is thinking…</p>
          {:else if engineSan}<p class="muted">Engine's choice for {sideToMove}: <span class="san">{engineSan}</span> <span class="dot sky"></span></p>{/if}
          <div class="row">
            <button class="btn small" onclick={() => app.exploreUndo(app.prefs.autoReply ? 2 : 1)} disabled={!app.explore.moves.length}>Undo</button>
            <button class="btn small" onclick={() => app.exploreReset()} disabled={!app.explore.moves.length}>Reset</button>
            <button class="btn small" onclick={() => app.exploreEngineMove()} disabled={app.explore.thinking}>Engine move</button>
            <label class="toggle"><input type="checkbox" checked={app.prefs.autoReply} onchange={(e) => app.setPref('autoReply', e.currentTarget.checked)} /> Auto-reply</label>
          </div>
          <button class="btn primary back" onclick={() => app.setMode('watch')}>← Back to the book</button>
        </section>
      {:else}
        {#if node.depth > 0 && lineStart}
          <div class="line-banner">
            <span>Side line · <strong>{lineStart.lineTitle}</strong></span>
            <button class="btn small ghost" onclick={() => app.goTo(lineStart.parent ? mainChild(lineStart.parent) ?? lineStart.parent : undefined)}>Back to main line</button>
          </div>
        {/if}

        <section class="card step" bind:this={stepEl}>
          {#if section.intro && node.id === 'root'}<p class="intro">{@html md(section.intro)}</p>{/if}
          <div class="step-head">
            <h3>{node.label || (node.id === 'root' ? 'Start' : node.step.fen ? 'Diagram' : 'Note')}</h3>
            <div class="chips">
              {#if node.step.diagram}<span class="chip" title="This position is printed in the book">📖 diagram</span>{/if}
              {#if node.step.page}<span class="chip">p. {node.step.page}</span>{/if}
            </div>
          </div>
          {#if app.quiz && app.quiz.nodeId === node.id && app.quiz.message && app.mode === 'play'}
            <p class="feedback {app.quiz.tone}">{app.quiz.message}</p>
          {/if}
          {#if node.step.text}<p class="text">{@html md(node.step.text)}</p>{/if}
          {#if !node.step.text && !node.step.rule && !node.step.note}
            <p class="muted">{node.id === 'root' ? 'Press ▶ or → to begin.' : 'No comment on this move — keep going.'}</p>
          {/if}
          {#if node.step.rule}
            <div class="callout rule"><span class="ico">📌</span><p>{@html md(node.step.rule)}</p></div>
          {/if}
          {#if node.step.note && app.prefs.showNotes}
            <div class="callout note"><span class="ico">💡</span><p>{@html md(node.step.note)}</p></div>
          {/if}
        </section>

        {#if pendingQuestion && next?.step.quiz}
          <section class="card question">
            <p class="q-label">Question</p>
            <p class="q">{@html md(next.step.quiz.prompt)}</p>
            <div class="row">
              <button class="btn primary" onclick={() => app.forward()}>Reveal ▸</button>
              <button class="btn" onclick={() => app.setMode('play')}>Try it on the board</button>
            </div>
          </section>
        {/if}

        {#if playPrompt && next}
          <section class="card question">
            <p class="q-label">Your move · {app.userColor === 'w' ? 'White' : 'Black'}</p>
            <p class="q">{@html md(next.step.quiz?.prompt ?? "Find the move the book plays.")}</p>
            {#if app.quiz && app.quiz.nodeId === next.id && app.quiz.message}
              <p class="feedback {app.quiz.tone}">{@html md(app.quiz.message)}</p>
            {/if}
            <div class="row">
              <button class="btn" onclick={() => app.showHint()} disabled={!next.step.quiz?.hints?.length}>Hint</button>
              <button class="btn" class:primary={app.quiz?.reveal} onclick={() => app.showAnswer()}>Show me</button>
            </div>
          </section>
        {:else if app.mode === 'play'}
          <section class="continue">
            {#if app.isPlaySteppedBack}
              <button class="btn primary" onclick={() => app.toEnd()}>Back to current ▸</button>
            {:else if next}
              <button class="btn primary" onclick={() => app.continuePlay()}>
                {node.id === 'root' ? 'Start ▸' : 'Continue ▸'}
              </button>
            {/if}
            {#if node.id !== 'root' || app.playFurthest > 0}
              <button class="btn small ghost" onclick={() => app.restartPlay()}>↺ Start over</button>
            {/if}
          </section>
        {/if}

        {#if alternatives.length && (app.mode === 'watch' || app.mode === 'play')}
          <section class="alts">
            <div class="alts-head">
              <p class="muted small">
                {alternatives.length === 1 ? 'Side line' : `Side lines (${alternatives.length})`}
              </p>
              <button
                class="btn small ghost ghost-toggle"
                class:on={anyGhostOn}
                onclick={toggleAllGhosts}
                title="Turn all side-line ghosts on or off"
              >
                <span class="ghost-dot" aria-hidden="true"></span>
                {#if alternatives.length === 1}
                  Ghost {anyGhostOn ? 'on' : 'off'}
                {:else}
                  {allGhostsOn ? 'All on' : anyGhostOn ? 'Some on' : 'All off'}
                {/if}
              </button>
            </div>
            <div class="row">
              {#each alternatives as alt, i (alt.id)}
                {@const on = isLineVisible(alt.id)}
                <div
                  class="alt-item"
                  class:off={!on}
                  onmouseenter={() => (hoveredLineId = alt.id)}
                  onmouseleave={() => (hoveredLineId = null)}
                >
                  <button
                    class="alt-eye"
                    class:on
                    onclick={() => toggleLineGhost(alt.id)}
                    aria-pressed={on}
                    title={on ? `Hide ghost for ${alt.lineTitle}` : `Show ghost for ${alt.lineTitle}`}
                  >
                    {#if alternatives.length > 1}
                      <span class="alt-num" style="background: {on ? SIDE_TINTS[i % SIDE_TINTS.length] : 'var(--border)'}">{i + 1}</span>
                    {:else}
                      <span class="alt-dot" style="background: {on ? SIDE_TINTS[0] : 'var(--border)'}"></span>
                    {/if}
                  </button>
                  <button
                    class="alt-label"
                    onclick={() => {
                      if (app.mode === 'watch') app.goTo(alt);
                      else toggleLineGhost(alt.id);
                    }}
                    title={app.mode === 'watch' ? `Step into ${alt.lineTitle}` : on ? `Hide ghost for ${alt.lineTitle}` : `Show ghost for ${alt.lineTitle}`}
                  >
                    {alt.lineTitle}
                  </button>
                </div>
              {/each}
            </div>
          </section>
        {/if}

        {#if atEnd && node.depth === 0}
          <section class="card done">
            <p>✨ End of this section.</p>
            {#if !isLastSection}<button class="btn primary" onclick={() => app.nextSection()}>Next section →</button>{/if}
          </section>
        {/if}
      {/if}

      <p class="keys muted">{app.mode === 'play' ? 'Enter continue · ← → review played moves · f flip · 1 2 3 modes' : '← → step · ↑ ↓ start/end · f flip · 1 2 3 modes'}</p>
    </aside>
  </div>
{/if}

<style>
  .study {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(320px, 420px);
    gap: 1.75rem;
    padding: 1.5rem 1.75rem 2rem;
    align-items: start;
    max-width: 1400px;
    margin: 0 auto;
  }
  .board-col {
    position: sticky;
    top: 1.25rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
  }
  .board-wrap {
    display: flex;
    gap: 10px;
    width: min(100%, calc((100vh - 9rem) * var(--board-size) / 100 + 24px));
    width: min(calc(100% * var(--board-size) / 100), calc(100vh - 9rem + 24px));
  }
  .board-box {
    flex: 1;
    min-width: 0;
  }
  .controls {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .sep {
    width: 10px;
  }
  .eval-text {
    margin: 0;
    font-size: 0.9em;
    display: flex;
    gap: 0.5em;
    align-items: center;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    min-width: 0;
    height: var(--board-h, auto);
  }
  .step {
    flex: 1 1 0;
    min-height: 120px;
    overflow-y: auto;
  }
  .head,
  .modes,
  .play-status,
  .question,
  .continue,
  .alts,
  .done,
  .line-banner,
  .explore,
  .keys {
    flex-shrink: 0;
  }
  .eyebrow {
    margin: 0 0 0.2rem;
    font-size: 0.8em;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .head {
    padding-right: 3rem;
  }
  .head h2 {
    font-size: 1.6em;
  }
  .intro {
    margin: 0 0 0.75rem;
    color: var(--muted);
  }
  .modes {
    align-self: flex-start;
  }
  .step-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.4rem;
  }
  .step-head h3 {
    font-family: var(--font-mono);
    font-size: 1.15em;
  }
  .chips {
    display: flex;
    gap: 4px;
  }
  .text {
    margin: 0;
  }
  .callout {
    display: flex;
    gap: 0.6rem;
    border-radius: var(--radius-sm);
    padding: 0.65rem 0.8rem;
    margin-top: 0.75rem;
  }
  .callout p {
    margin: 0;
  }
  .callout.rule {
    background: color-mix(in srgb, var(--hl-butter) 26%, var(--panel));
  }
  .callout.note {
    background: color-mix(in srgb, var(--hl-sky) 20%, var(--panel));
  }
  .ico {
    line-height: 1.5;
  }
  .question {
    background: color-mix(in srgb, var(--accent) 14%, var(--panel));
  }
  .q-label {
    margin: 0;
    font-size: 0.78em;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--accent);
  }
  .q {
    margin: 0.3rem 0 0.8rem;
    font-weight: 500;
  }
  .feedback {
    margin: 0.4rem 0 0.8rem;
    padding: 0.55rem 0.75rem;
    border-radius: var(--radius-sm);
  }
  .feedback.good {
    background: color-mix(in srgb, var(--hl-mint) 30%, var(--panel));
  }
  .feedback.bad {
    background: color-mix(in srgb, var(--hl-peach) 32%, var(--panel));
  }
  .feedback.info {
    background: var(--panel-alt);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    align-items: center;
  }
  .line-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--accent) 12%, var(--panel));
    font-size: 0.92em;
  }
  .alts-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.35rem;
  }
  .alts .small {
    margin: 0;
    font-size: 0.85em;
  }
  .ghost-toggle {
    font-size: 0.78em;
    padding: 0.18em 0.55em;
    color: var(--muted);
    border-radius: 999px;
  }
  .ghost-toggle.on {
    color: var(--text);
    background: var(--panel-alt);
  }
  .ghost-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1.5px dashed var(--muted);
    display: inline-block;
  }
  .ghost-toggle.on .ghost-dot {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .alt-item {
    display: inline-flex;
    align-items: center;
    background: var(--panel-alt);
    border-radius: var(--radius-sm);
    font-size: 0.88em;
    font-weight: 500;
    overflow: hidden;
    transition: opacity 0.15s ease, background-color 0.15s ease;
  }
  .alt-item.off {
    opacity: 0.55;
  }
  .alt-eye,
  .alt-label {
    border: none;
    background: transparent;
    color: inherit;
    display: inline-flex;
    align-items: center;
    padding: 0.3em 0.5em;
  }
  .alt-eye {
    padding-right: 0.35em;
  }
  .alt-label {
    padding-left: 0.15em;
    padding-right: 0.7em;
    text-align: left;
  }
  .alt-eye:hover,
  .alt-label:hover {
    background: color-mix(in srgb, var(--text) 7%, transparent);
  }
  .alt-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 17px;
    height: 17px;
    padding: 0 4px;
    border-radius: 999px;
    color: #ffffff;
    font-size: 0.75em;
    font-weight: 700;
    flex-shrink: 0;
    transition: background-color 0.15s;
  }
  .alt-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex-shrink: 0;
    transition: background-color 0.15s;
  }
  .continue {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .continue .san {
    opacity: 0.85;
  }
  .done {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: color-mix(in srgb, var(--hl-mint) 22%, var(--panel));
  }
  .done p {
    margin: 0;
    font-weight: 500;
  }
  .moves {
    max-height: min(340px, 38%);
    overflow: auto;
    flex-shrink: 0;
  }
  .play-status {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.85rem 1.1rem;
  }
  .play-side {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.94em;
  }
  .play-side .chip {
    margin-left: auto;
  }
  .play-side .chip.active-turn {
    background: color-mix(in srgb, var(--accent) 18%, var(--panel));
    color: var(--accent);
    font-weight: 600;
  }
  .side-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid;
    flex-shrink: 0;
  }
  .play-status .progress {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.78em;
    font-weight: 600;
    color: var(--muted);
  }
  .play-status .bar {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--panel-alt);
    overflow: hidden;
  }
  .play-status .bar > span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
  }
  .explore h3 {
    margin-bottom: 0.3rem;
  }
  .explore p {
    margin: 0 0 0.6rem;
  }
  .explore-moves {
    font-family: var(--font-mono);
  }
  .explore .back {
    margin-top: 0.8rem;
  }
  .toggle {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
    font-size: 0.88em;
    color: var(--muted);
    margin-left: 0.3rem;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .dot.sky {
    background: var(--hl-sky);
  }
  .keys {
    font-size: 0.78em;
    text-align: center;
    margin: 0;
  }
  @media (max-width: 1000px) {
    .study {
      grid-template-columns: 1fr;
      padding: 1rem;
    }
    .board-col {
      position: static;
    }
    .board-wrap {
      width: min(100%, 640px);
    }
    .panel {
      height: auto;
    }
    .step {
      flex: none;
      min-height: 0;
      overflow-y: visible;
    }
    .moves {
      max-height: 340px;
    }
  }
</style>
