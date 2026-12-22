<script lang="ts">
  import { app } from '../lib/app.svelte.ts';
  import { BRUSHES } from '../lib/theme.ts';

  const resume = $derived.by(() => {
    // The most recently touched section that isn't finished.
    let best: { lessonId: string; sectionId: string; title: string; updated: number } | null = null;
    for (const { lesson, section } of app.sectionList) {
      const p = app.progress[section.id];
      if (p && !p.done && (!best || p.updated > best.updated))
        best = { lessonId: lesson.id, sectionId: section.id, title: `${lesson.title} · ${section.title}`, updated: p.updated };
    }
    return best;
  });
  const first = $derived(app.sectionList[0]);
</script>

<div class="home">
  <header class="hero">
    <p class="eyebrow">{app.outline?.authors}</p>
    <h1>{app.outline?.title}</h1>
    <p class="lead">A study companion: every game from the book on an interactive board, with the book's ideas drawn on it, questions to answer move by move, and an engine for "what if?"</p>
    <div class="row">
      {#if resume}
        <a class="btn primary" href="#/l/{resume.lessonId}/{resume.sectionId}">Continue · {resume.title}</a>
      {:else if first}
        <a class="btn primary" href="#/l/{first.lesson.id}/{first.section.id}">Start Lesson 1</a>
      {/if}
      <a class="btn" href="#/settings">Customize the look</a>
    </div>
  </header>

  <section class="how">
    <div class="card">
      <h3>Watch</h3>
      <p>Step through each game with ← →. The book's comments appear beside the board, and beginner notes explain the why.</p>
    </div>
    <div class="card">
      <h3>Your move</h3>
      <p>At the book's questions, the board waits for you. Wrong moves get a hint, or the book's own reason it fails.</p>
    </div>
    <div class="card">
      <h3>What if?</h3>
      <p>Leave the book line and play your own idea. The engine replies, and the bar shows who the change favours.</p>
    </div>
  </section>

  <section class="legend card">
    <h3>Reading the board</h3>
    <ul>
      {#each BRUSHES as b}
        <li><span class="sw" style="background: var(--hl-{b.name})"></span><strong>{b.label}</strong> <span class="muted">{b.meaning}</span></li>
      {/each}
    </ul>
  </section>

  {#each app.outline?.parts ?? [] as part}
    <h2 class="part">{part.title}</h2>
    <div class="lessons">
      {#each part.lessons as ol}
        {@const lesson = app.lessons.find((l) => l.id === ol.id)}
        {#if lesson}
          <a class="lesson card" href="#/l/{lesson.id}/{lesson.sections[0].id}">
            <div class="top">
              <span class="n">{ol.number}</span>
              <span class="pct">{app.lessonPercent(lesson)}%</span>
            </div>
            <h3>{ol.title}</h3>
            <p class="game">{ol.game}</p>
            <p class="topics muted">{ol.topics}</p>
            <div class="bar"><div style="width: {app.lessonPercent(lesson)}%"></div></div>
          </a>
        {:else}
          <div class="lesson card locked">
            <div class="top"><span class="n">{ol.number}</span><span class="chip">coming soon</span></div>
            <h3>{ol.title}</h3>
            <p class="game">{ol.game}</p>
            <p class="topics muted">{ol.topics}</p>
          </div>
        {/if}
      {/each}
    </div>
  {/each}
</div>

<style>
  .home {
    max-width: 1100px;
    margin: 0 auto;
    padding: 2.5rem 1.75rem 4rem;
  }
  .hero {
    padding: 2.25rem;
    border-radius: calc(var(--radius) * 1.4);
    background:
      radial-gradient(circle at 92% 18%, color-mix(in srgb, var(--hl-peach) 45%, transparent) 0 70px, transparent 71px),
      radial-gradient(circle at 80% 85%, color-mix(in srgb, var(--hl-mint) 45%, transparent) 0 46px, transparent 47px),
      color-mix(in srgb, var(--accent) 13%, var(--panel));
  }
  .eyebrow {
    margin: 0 0 0.4rem;
    font-size: 0.8em;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }
  h1 {
    font-size: clamp(2rem, 4vw, 3rem);
    max-width: 16ch;
  }
  .lead {
    max-width: 56ch;
    margin: 0.9rem 0 1.4rem;
    font-size: 1.05em;
  }
  .row {
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .row a {
    text-decoration: none;
  }
  .how {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
    margin: 1.25rem 0;
  }
  .how p {
    margin: 0.4rem 0 0;
    color: var(--muted);
  }
  .legend ul {
    list-style: none;
    padding: 0;
    margin: 0.6rem 0 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 0.4rem 1rem;
  }
  .legend li {
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .sw {
    width: 14px;
    height: 14px;
    border-radius: 4px;
    flex-shrink: 0;
    transform: translateY(2px);
  }
  .part {
    margin: 2rem 0 0.8rem;
    font-size: 1.2em;
  }
  .lessons {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 1rem;
  }
  .lesson {
    text-decoration: none;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    transition: transform 0.15s ease;
  }
  a.lesson:hover {
    transform: translateY(-2px);
  }
  .lesson.locked {
    opacity: 0.6;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.3rem;
  }
  .n {
    width: 2rem;
    height: 2rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--board-dark);
    color: var(--panel);
    font-weight: 700;
    font-family: var(--font-mono);
  }
  .pct {
    font-size: 0.85em;
    color: var(--muted);
    font-weight: 600;
  }
  .game {
    margin: 0;
    font-size: 0.92em;
    font-weight: 500;
  }
  .topics {
    margin: 0.2rem 0 0.6rem;
    font-size: 0.85em;
    flex: 1;
  }
  .bar {
    height: 6px;
    border-radius: 999px;
    background: var(--panel-alt);
    overflow: hidden;
  }
  .bar div {
    height: 100%;
    background: var(--hl-mint);
    border-radius: 999px;
  }
  @media (max-width: 800px) {
    .how {
      grid-template-columns: 1fr;
    }
  }
</style>
