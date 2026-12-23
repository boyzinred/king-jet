<script lang="ts">
  import { app } from '../lib/app.svelte.ts';
  import { sideLines, mainChild, type Node } from '../lib/study.ts';
  import { md } from '../lib/md.ts';
  import { describeEval } from '../lib/engine.ts';
  import { Chess } from 'chess.js';
  import Board from './Board.svelte';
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
  const alternatives = $derived(node ? sideLines(node) : []);
  const showShapes = $derived(app.mode !== 'explore' || (app.explore?.moves.length ?? 0) === 0);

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
  const isLastSection = $derived(app.sectionList.at(-1)?.section.id === app.sectionId);
  const atEnd = $derived(!!node && !mainChild(node));

  function onKey(e: KeyboardEvent) {
    if (app.view !== 'study' || app.settingsOpen || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
    const nav = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    // In "Your move" the keyboard can't step through moves, so answers can't be peeked.
    if (nav.includes(e.key) && app.mode === 'play') {
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowRight') { app.forward(); e.preventDefault(); }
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
      <div class="board-wrap" style="--board-size: {app.prefs.boardSize}">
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
            movable={app.movableColor}
            check={app.mode === 'explore' ? false : node.check}
            theme={app.theme}
            coords={app.prefs.coords}
            animation={app.prefs.animation}
            onmove={(f, t) => app.onBoardMove(f, t)}
          />
        </div>
      </div>
      <div class="controls">
        <button class="btn icon ghost" title="Start (↑)" onclick={() => app.toStart()} disabled={!app.canNavigate}>⏮</button>
        <button class="btn icon" title={app.mode === 'explore' ? 'Undo' : 'Back (←)'} onclick={() => app.back()} disabled={app.mode === 'play'}>◀</button>
        <button class="btn icon primary" title="Forward (→)" onclick={() => app.forward()} disabled={!app.canNavigate || !next}>▶</button>
        <button class="btn icon ghost" title="End (↓)" onclick={() => app.toEnd()} disabled={!app.canNavigate}>⏭</button>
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

    <aside class="panel">
      <header class="head">
        <p class="eyebrow">Lesson {lesson?.number} · {lesson?.title}</p>
        <h2>{section.title}</h2>
      </header>

      <div class="segmented modes" role="tablist">
        <button class:active={app.mode === 'watch'} onclick={() => app.setMode('watch')} title="Step through the book (1)">Watch</button>
        <button class:active={app.mode === 'play'} onclick={() => app.setMode('play')} title="Find the book's moves yourself (2)">Your move</button>
        <button class:active={app.mode === 'explore'} onclick={() => app.setMode('explore')} disabled={node.staticPos} title="Play your own moves against the engine (3)">What if?</button>
      </div>

      <section class="card moves">
        <MoveLine start={app.root && (app.root.step.text ? app.root : mainChild(app.root))} current={app.nodeId} onpick={(n) => app.goTo(n)} />
      </section>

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

        <section class="card step">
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
            {#if next}
              <button class="btn primary" onclick={() => app.continuePlay()}>
                Continue ▸ {#if next.san}<span class="san">{next.label}</span>{/if}
              </button>
            {/if}
            <button class="btn small ghost" onclick={() => app.restartPlay()}>↺ Start over</button>
          </section>
        {/if}

        {#if alternatives.length && app.mode === 'watch'}
          <section class="alts">
            <p class="muted small">The book also looks at:</p>
            <div class="row">
              {#each alternatives as alt (alt.id)}
                <button class="btn small" onclick={() => app.goTo(alt)}>{alt.lineTitle}</button>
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

      <p class="keys muted">{app.mode === 'play' ? 'Your move: use Continue to go on · f flip · 1 2 3 modes' : '← → step · ↑ ↓ start/end · f flip · 1 2 3 modes'}</p>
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
  .alts .small {
    margin: 0 0 0.35rem;
    font-size: 0.85em;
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
    max-height: 340px;
    overflow: auto;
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
  }
</style>
