<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/app.svelte.ts';
  import { usesLocalContent } from './lib/content.ts';
  import Sidebar from './components/Sidebar.svelte';
  import StudyView from './components/StudyView.svelte';
  import Home from './components/Home.svelte';
  import Settings from './components/Settings.svelte';
  import Login from './components/Login.svelte';

  let menuOpen = $state(false);
  onMount(() => void app.init());

  const needsLogin = $derived(app.authReady && !usesLocalContent && !app.session);
</script>

{#if !app.authReady}
  <div class="center muted">Loading…</div>
{:else if needsLogin}
  <Login />
{:else}
  <div class="shell">
    <Sidebar bind:open={menuOpen} />
    {#if menuOpen}<button class="scrim" aria-label="Close menu" onclick={() => (menuOpen = false)}></button>{/if}
    <main>
      <button class="btn small menu" onclick={() => (menuOpen = true)}>☰ Lessons</button>
      {#if app.view === 'settings'}
        <Settings />
      {:else if app.loading}
        <div class="center muted">Opening your library…</div>
      {:else if app.contentError}
        <div class="center">
          <div class="card problem">
            <h2>Can't open the library yet</h2>
            {#if app.contentError.kind === 'not-exposed'}
              <p>The database is set up, but the <code>king_jet</code> schema still has to be exposed to the API. In the Supabase dashboard for <strong>rios-reads</strong>, open <em>Project Settings → Data API</em> and add <code>king_jet</code> to <em>Exposed schemas</em>, then reload.</p>
            {:else if app.contentError.kind === 'not-member'}
              <p>You're signed in as <strong>{app.session?.user.email}</strong>, but this account isn't on King Jet's member list. The book content is private.</p>
            {:else}
              <p>{app.contentError.message}</p>
            {/if}
            <div class="row">
              <button class="btn primary" onclick={() => app.load()}>Try again</button>
              <a class="btn" href="#/settings">Settings</a>
            </div>
          </div>
        </div>
      {:else if app.view === 'study'}
        <StudyView />
      {:else}
        <Home />
      {/if}
    </main>
  </div>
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
    max-width: 520px;
  }
  .problem p {
    margin: 0.6rem 0 1rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
  .row a {
    text-decoration: none;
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
