<script lang="ts">
  import { app } from '../lib/app.svelte.ts';
  import { usesLocalContent } from '../lib/content.ts';

  let { open = $bindable(false) }: { open?: boolean } = $props();

  const kindIcon: Record<string, string> = { concept: '◇', game: '♞', supplement: '＋', review: '✓', answers: '?' };
  let expanded = $state<Record<string, boolean>>({});

  $effect(() => {
    if (app.lessonId) expanded[app.lessonId] = true;
  });

  function ring(p: number) {
    const c = 2 * Math.PI * 7;
    return `${(p / 100) * c} ${c}`;
  }
</script>

<nav class="sidebar" class:open>
  <a class="back" href="#/" onclick={() => (open = false)}>← Library</a>
  <a class="brand" href="#/b/{app.book?.id}" onclick={() => (open = false)}>
    <span class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <span>
      <strong>{app.book?.title}</strong>
      <small>{app.book?.authors}</small>
    </span>
  </a>

  <div class="tree">
    {#each app.book?.parts ?? [] as part}
      <p class="part">{part.title}</p>
      {#each part.lessons as ol}
        {@const lesson = app.lessons.find((l) => l.id === ol.id)}
        {#if lesson}
          {@const pct = app.lessonPercent(lesson)}
          <button class="lesson" class:current={app.lessonId === lesson.id} onclick={() => (expanded[lesson.id] = !expanded[lesson.id])}>
            <svg class="ring" viewBox="0 0 18 18" aria-label="{pct}% done">
              <circle cx="9" cy="9" r="7" class="track" />
              <circle cx="9" cy="9" r="7" class="fill" stroke-dasharray={ring(pct)} />
            </svg>
            <span class="num">{lesson.number}</span>
            <span class="title">{lesson.title}</span>
            <span class="caret" class:down={expanded[lesson.id]}>›</span>
          </button>
          {#if expanded[lesson.id]}
            <ul class="sections">
              {#each lesson.sections as s}
                {@const sp = app.sectionPercent(s.id)}
                <li>
                  <a
                    href="#/b/{app.book?.id}/{lesson.id}/{s.id}"
                    class:active={app.view === 'study' && app.sectionId === s.id}
                    onclick={() => (open = false)}
                  >
                    <span class="kind">{kindIcon[s.kind] ?? '·'}</span>
                    <span class="stitle">{s.title}</span>
                    <span class="dot" class:half={sp > 0 && sp < 100} class:full={sp === 100}></span>
                  </a>
                </li>
              {/each}
            </ul>
          {/if}
        {:else}
          <div class="lesson locked" title="Not added yet">
            <span class="ring-placeholder"></span>
            <span class="num">{ol.number}</span>
            <span class="title">{ol.title}</span>
            <span class="soon">soon</span>
          </div>
        {/if}
      {/each}
    {/each}
  </div>

  <div class="foot">
    {#if usesLocalContent}
      <span class="sync">local content · not synced</span>
    {:else}
      <span class="sync" title="Progress and settings are saved to the cloud">
        {app.syncState === 'saving' ? '☁︎ saving…' : app.syncState === 'offline' ? '⚠︎ offline — will retry' : '☁︎ saved'}
      </span>
      <button class="btn ghost small" onclick={() => app.lockSite()} title="Lock this device">🔒 Lock</button>
    {/if}
  </div>
</nav>

<style>
  .sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
    width: 290px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border-right: 1px solid var(--border);
  }
  .back {
    display: block;
    padding: 1rem 1.25rem 0;
    font-size: 0.85em;
    color: var(--muted);
    text-decoration: none;
    font-weight: 500;
  }
  .back:hover {
    color: var(--text);
  }
  .brand {
    display: flex;
    gap: 0.7rem;
    align-items: center;
    padding: 0.6rem 1.25rem 1rem;
    text-decoration: none;
  }
  .brand strong {
    display: block;
    font-family: var(--font-heading);
    font-size: 1.08em;
    line-height: 1.2;
  }
  .brand small {
    display: block;
    color: var(--muted);
    font-size: 0.8em;
    line-height: 1.3;
  }
  .logo {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    overflow: hidden;
    flex-shrink: 0;
  }
  .logo i:nth-child(1),
  .logo i:nth-child(4) {
    background: var(--board-light);
  }
  .logo i:nth-child(2),
  .logo i:nth-child(3) {
    background: var(--board-dark);
  }
  .tree {
    flex: 1;
    overflow-y: auto;
    padding: 0 0.75rem 1rem;
  }
  .part {
    margin: 1rem 0.5rem 0.4rem;
    font-size: 0.72em;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .lesson {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    border: none;
    background: transparent;
    padding: 0.5rem 0.55rem;
    border-radius: var(--radius-sm);
    text-align: left;
    font-weight: 500;
  }
  .lesson:hover {
    background: var(--panel-alt);
  }
  .lesson.current {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .lesson.locked {
    color: var(--muted);
    cursor: default;
    opacity: 0.7;
  }
  .num {
    font-family: var(--font-mono);
    font-size: 0.82em;
    color: var(--muted);
    width: 1.2em;
  }
  .title {
    flex: 1;
    line-height: 1.3;
  }
  .caret {
    color: var(--muted);
    transition: transform 0.2s;
  }
  .caret.down {
    transform: rotate(90deg);
  }
  .soon {
    font-size: 0.72em;
    background: var(--panel-alt);
    border-radius: 999px;
    padding: 0.05em 0.55em;
  }
  .ring {
    width: 18px;
    height: 18px;
    transform: rotate(-90deg);
    flex-shrink: 0;
  }
  .ring-placeholder {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2.5px dashed var(--border);
    flex-shrink: 0;
  }
  .ring circle {
    fill: none;
    stroke-width: 2.6;
  }
  .ring .track {
    stroke: var(--panel-alt);
  }
  .ring .fill {
    stroke: var(--hl-mint);
    stroke-linecap: round;
    transition: stroke-dasharray 0.4s;
  }
  .sections {
    list-style: none;
    margin: 0.15rem 0 0.5rem;
    padding: 0 0 0 1.4rem;
  }
  .sections a {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    padding: 0.35rem 0.55rem;
    border-radius: var(--radius-sm);
    text-decoration: none;
    font-size: 0.9em;
    color: var(--muted);
  }
  .sections a:hover {
    background: var(--panel-alt);
    color: var(--text);
  }
  .sections a.active {
    background: var(--accent);
    color: var(--accent-text);
  }
  .kind {
    width: 1em;
    text-align: center;
    opacity: 0.8;
  }
  .stitle {
    flex: 1;
    line-height: 1.3;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--border);
    flex-shrink: 0;
  }
  .dot.half {
    background: var(--hl-butter);
  }
  .dot.full {
    background: var(--hl-mint);
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
    padding: 0.75rem 1rem 1rem;
    border-top: 1px solid var(--border);
  }
  .foot a {
    text-decoration: none;
  }
  .foot a.active {
    background: var(--panel-alt);
  }
  .sync {
    font-size: 0.78em;
    color: var(--muted);
    flex: 1;
  }
  @media (max-width: 900px) {
    .sidebar {
      position: fixed;
      left: 0;
      top: 0;
      z-index: 30;
      transform: translateX(-100%);
      transition: transform 0.25s ease;
    }
    .sidebar.open {
      transform: none;
    }
  }
</style>
