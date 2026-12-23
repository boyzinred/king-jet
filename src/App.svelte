<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/app.svelte.ts';
  import Sidebar from './components/Sidebar.svelte';
  import StudyView from './components/StudyView.svelte';
  import Library from './components/Library.svelte';
  import BookHome from './components/BookHome.svelte';
  import Settings from './components/Settings.svelte';
  import Unlock from './components/Unlock.svelte';

  let menuOpen = $state(false);
  onMount(() => void app.init());

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && app.settingsOpen) app.settingsOpen = false;
  }
</script>

<svelte:window onkeydown={onKey} />

{#if app.booting}
  <div class="center muted">Loading…</div>
{:else if app.locked}
  <Unlock />
{:else}
  <button class="gear" class:on={app.settingsOpen} onclick={() => (app.settingsOpen = !app.settingsOpen)} aria-label="Settings" title="Settings">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.4-2.1.02-1.4 1.98-1.55a.5.5 0 0 0 .12-.64l-1.88-3.25a.5.5 0 0 0-.6-.22l-2.33.94a7.3 7.3 0 0 0-1.2-.7L15.2 4.1a.5.5 0 0 0-.5-.42h-3.75a.5.5 0 0 0-.5.42l-.35 2.47c-.43.18-.83.42-1.2.7l-2.33-.94a.5.5 0 0 0-.6.22L4.08 9.8a.5.5 0 0 0 .12.64L6.18 12l-.02.7.02.7-1.98 1.55a.5.5 0 0 0-.12.64l1.88 3.25c.12.22.38.3.6.22l2.33-.94c.37.28.77.52 1.2.7l.35 2.47c.04.24.25.42.5.42h3.75a.5.5 0 0 0 .5-.42l.35-2.47c.43-.18.83-.42 1.2-.7l2.33.94c.22.08.48 0 .6-.22l1.88-3.25a.5.5 0 0 0-.12-.64Z"/></svg>
  </button>

  {#if app.view === 'library'}
    <main class="solo">
      {#if app.loading}<div class="center muted">Opening your library…</div>
      {:else if app.error}
        <div class="center"><div class="card problem"><h2>Can't open the library</h2><p>{app.error}</p><button class="btn primary" onclick={() => app.load()}>Try again</button></div></div>
      {:else}<Library />{/if}
    </main>
  {:else}
    <div class="shell">
      <Sidebar bind:open={menuOpen} />
      {#if menuOpen}<button class="scrim" aria-label="Close menu" onclick={() => (menuOpen = false)}></button>{/if}
      <main>
        <button class="btn small menu" onclick={() => (menuOpen = true)}>☰ Lessons</button>
        {#if app.view === 'study'}<StudyView />{:else}<BookHome />{/if}
      </main>
    </div>
  {/if}

  {#if app.settingsOpen}
    <div class="overlay">
      <button class="backdrop" aria-label="Close settings" onclick={() => (app.settingsOpen = false)}></button>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Settings">
        <button class="btn icon ghost close" onclick={() => (app.settingsOpen = false)} aria-label="Close settings">✕</button>
        <Settings />
      </div>
    </div>
  {/if}
{/if}

<style>
  .shell {
    display: flex;
    min-height: 100vh;
  }
  main {
    flex: 1;
    min-width: 0;
  }
  .center {
    min-height: 70vh;
    display: grid;
    place-items: center;
    padding: 2rem;
  }
  .problem {
    max-width: 480px;
  }
  .problem p {
    margin: 0.6rem 0 1rem;
  }
  .gear {
    position: fixed;
    top: 14px;
    right: 16px;
    z-index: 50;
    width: 42px;
    height: 42px;
    border: none;
    border-radius: 50%;
    background: var(--panel);
    color: var(--muted);
    display: grid;
    place-items: center;
    box-shadow: 0 0 0 1px var(--border);
    transition: color 0.15s, transform 0.3s ease, background-color 0.15s;
  }
  .gear:hover {
    color: var(--text);
    transform: rotate(40deg);
  }
  .gear.on {
    background: var(--accent);
    color: var(--accent-text);
    box-shadow: none;
  }
  .gear svg {
    width: 21px;
    height: 21px;
    fill: currentColor;
  }
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 40;
    display: flex;
    justify-content: flex-end;
  }
  .backdrop {
    position: absolute;
    inset: 0;
    border: none;
    background: color-mix(in srgb, var(--text) 22%, transparent);
    backdrop-filter: blur(2px);
    animation: fade 0.2s ease;
  }
  .sheet {
    position: relative;
    width: min(1180px, 96vw);
    height: 100%;
    overflow-y: auto;
    background: var(--bg);
    border-radius: var(--radius) 0 0 var(--radius);
    animation: slide 0.25s cubic-bezier(0.2, 0.8, 0.3, 1);
  }
  .close {
    position: absolute;
    top: 14px;
    right: 66px;
    z-index: 2;
  }
  @keyframes slide {
    from { transform: translateX(40px); opacity: 0; }
  }
  @keyframes fade {
    from { opacity: 0; }
  }
  .menu {
    display: none;
    margin: 1rem 1rem 0;
  }
  .scrim {
    display: none;
  }
  @media (max-width: 900px) {
    .menu {
      display: inline-flex;
    }
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 20;
      border: none;
      background: color-mix(in srgb, var(--text) 25%, transparent);
    }
  }
</style>
