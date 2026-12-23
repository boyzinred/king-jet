<script lang="ts">
  import { app } from '../lib/app.svelte.ts';

  const totalLessons = (b: (typeof app.books)[number]) => b.parts.reduce((a, p) => a + p.lessons.length, 0);
</script>

<div class="library">
  <header>
    <div class="brand">
      <span class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span>
        <h1>King Jet</h1>
        <p class="muted">Your chess library</p>
      </span>
    </div>
  </header>

  <section class="shelf">
    {#each app.books as b (b.id)}
      {@const resume = app.resumePoint(b.id)}
      {@const pct = app.bookPercent(b.id)}
      <article class="book">
        <a class="cover" href="#/b/{b.id}" style="--c: {b.cover?.color ?? 'var(--board-dark)'}; --a: {b.cover?.accent ?? 'var(--hl-peach)'}">
          <span class="spine"></span>
          <span class="art" aria-hidden="true">
            {#each Array(9) as _, i}<i class:d={i % 2 === 1}></i>{/each}
          </span>
          <span class="ctitle">{b.title}</span>
          <span class="cauth">{b.authors}</span>
        </a>
        <div class="info">
          <h2><a href="#/b/{b.id}">{b.title}</a></h2>
          <p class="muted">{b.authors}{b.year ? ` · ${b.year}` : ''}</p>
          {#if b.subtitle}<p class="sub">{b.subtitle}</p>{/if}
          <p class="meta">
            <span class="chip">{b.available.length} of {totalLessons(b)} lessons ready</span>
            <span class="chip">{pct}% studied</span>
          </p>
          <div class="bar"><div style="width: {pct}%"></div></div>
          <div class="row">
            {#if resume}
              <a class="btn primary" href="#/b/{b.id}/{resume.lesson.id}/{resume.section.id}">Continue · {resume.section.title}</a>
            {/if}
            <a class="btn" class:primary={!resume} href="#/b/{b.id}">Open book</a>
          </div>
        </div>
      </article>
    {/each}

    <article class="book placeholder">
      <div class="cover empty"><span>＋</span></div>
      <div class="info">
        <h2>More books</h2>
        <p class="muted">New books appear here as they're added. Each one gets the same board, lessons and study modes.</p>
      </div>
    </article>
  </section>
</div>

<style>
  .library {
    max-width: 1100px;
    margin: 0 auto;
    padding: 2.5rem 1.75rem 4rem;
  }
  .brand {
    display: flex;
    gap: 0.9rem;
    align-items: center;
    margin-bottom: 2rem;
  }
  .brand h1 {
    font-size: 2.2em;
  }
  .brand p {
    margin: 0.1rem 0 0;
  }
  .logo {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 52px;
    height: 52px;
    border-radius: 14px;
    overflow: hidden;
  }
  .logo i:nth-child(1),
  .logo i:nth-child(4) {
    background: var(--board-light);
  }
  .logo i:nth-child(2),
  .logo i:nth-child(3) {
    background: var(--board-dark);
  }
  .shelf {
    display: grid;
    gap: 1.25rem;
  }
  .book {
    display: grid;
    grid-template-columns: 190px 1fr;
    gap: 1.75rem;
    align-items: center;
    background: var(--panel);
    border-radius: calc(var(--radius) * 1.3);
    padding: 1.5rem;
  }
  .cover {
    position: relative;
    aspect-ratio: 3 / 4.2;
    border-radius: 6px var(--radius) var(--radius) 6px;
    background: var(--c);
    color: #fff;
    text-decoration: none;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: 1rem 1rem 1.1rem 1.4rem;
    overflow: hidden;
    transition: transform 0.2s ease;
  }
  .cover:hover {
    transform: translateY(-3px) rotate(-1deg);
  }
  .spine {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 10px;
    background: color-mix(in srgb, var(--c) 70%, #000 18%);
  }
  .art {
    position: absolute;
    top: 1.1rem;
    right: 1rem;
    display: grid;
    grid-template-columns: repeat(3, 14px);
    gap: 0;
    border-radius: 4px;
    overflow: hidden;
  }
  .art i {
    width: 14px;
    height: 14px;
    background: color-mix(in srgb, #fff 80%, var(--c));
  }
  .art i.d {
    background: var(--a);
  }
  .ctitle {
    font-family: var(--font-heading);
    font-weight: 700;
    font-size: 1.25em;
    line-height: 1.15;
    text-shadow: 0 1px 0 color-mix(in srgb, #000 15%, transparent);
  }
  .cauth {
    margin-top: 0.4rem;
    font-size: 0.75em;
    opacity: 0.9;
  }
  .cover.empty {
    background: var(--panel-alt);
    color: var(--muted);
    border: 2px dashed var(--border);
    align-items: center;
    justify-content: center;
    font-size: 2rem;
  }
  .info h2 {
    font-size: 1.6em;
  }
  .info h2 a {
    text-decoration: none;
  }
  .info p {
    margin: 0.3rem 0 0;
  }
  .sub {
    margin-top: 0.6rem !important;
  }
  .meta {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    margin: 0.9rem 0 0.6rem !important;
  }
  .bar {
    height: 6px;
    border-radius: 999px;
    background: var(--panel-alt);
    overflow: hidden;
    max-width: 420px;
  }
  .bar div {
    height: 100%;
    background: var(--hl-mint);
    border-radius: 999px;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-top: 1.1rem;
  }
  .row a {
    text-decoration: none;
  }
  .placeholder {
    opacity: 0.75;
  }
  @media (max-width: 640px) {
    .book {
      grid-template-columns: 1fr;
    }
    .cover {
      max-width: 180px;
    }
  }
</style>
