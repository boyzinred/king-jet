<script lang="ts">
  import type { Lesson, Review } from '../lib/types.ts';
  import { app } from '../lib/app.svelte.ts';

  let { lesson, review }: { lesson: Lesson; review: Review } = $props();
  let checked = $state<Record<string, boolean>>({});
</script>

<div class="review">
  <header>
    <p class="eyebrow">Lesson {lesson.number} · Review</p>
    <h2>{lesson.title}</h2>
    <p class="muted">{lesson.game} · pp. {lesson.pages}</p>
  </header>

  <div class="grid">
    <section class="card themes">
      <h3>Themes</h3>
      <ul>
        {#each review.themes as t}<li>{t}</li>{/each}
      </ul>
    </section>

    <section class="card guidelines">
      <h3>Guidelines</h3>
      <p class="muted small">Tick the ones you could explain to a friend.</p>
      <ul class="checks">
        {#each review.guidelines as g, i}
          <li>
            <label>
              <input type="checkbox" bind:checked={checked[`g${i}`]} />
              <span>{g}</span>
            </label>
          </li>
        {/each}
      </ul>
    </section>

    <section class="card advice">
      <h3>Advice</h3>
      <ul>
        {#each review.advice as a}<li>{a}</li>{/each}
      </ul>
    </section>
  </div>

  <div class="foot">
    <button class="btn" onclick={() => app.prevSection()}>← Back to the game</button>
    <button class="btn primary" onclick={() => app.nextSection()}>Supplementary games →</button>
  </div>
</div>

<style>
  .review {
    max-width: 1100px;
    margin: 0 auto;
    padding: 2rem 1.75rem 3rem;
  }
  header {
    margin-bottom: 1.5rem;
  }
  .eyebrow {
    margin: 0 0 0.2rem;
    font-size: 0.8em;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  h2 {
    font-size: 2em;
  }
  header p {
    margin: 0.3rem 0 0;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1.4fr;
    gap: 1rem;
  }
  .guidelines {
    grid-row: span 2;
    grid-column: 2;
  }
  .themes {
    background: color-mix(in srgb, var(--hl-sky) 14%, var(--panel));
  }
  .advice {
    background: color-mix(in srgb, var(--hl-butter) 18%, var(--panel));
  }
  h3 {
    margin-bottom: 0.6rem;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
    display: grid;
    gap: 0.45rem;
  }
  .checks {
    list-style: none;
    padding: 0;
  }
  .checks label {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    cursor: pointer;
  }
  .checks input {
    margin-top: 0.35em;
    accent-color: var(--accent);
  }
  .small {
    font-size: 0.85em;
    margin: -0.3rem 0 0.7rem;
  }
  .foot {
    display: flex;
    justify-content: space-between;
    margin-top: 1.5rem;
  }
  @media (max-width: 800px) {
    .grid {
      grid-template-columns: 1fr;
    }
    .guidelines {
      grid-column: auto;
      grid-row: auto;
    }
  }
</style>
