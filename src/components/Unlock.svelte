<script lang="ts">
  import { app } from '../lib/app.svelte.ts';

  let password = $state('');
  let busy = $state(false);
  let message = $state<string | null>(null);
  let shake = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!password) return;
    busy = true;
    message = await app.unlock(password);
    busy = false;
    if (message) {
      shake = true;
      setTimeout(() => (shake = false), 450);
      password = '';
    }
  }
</script>

<div class="wrap">
  <form class="card gate" class:shake onsubmit={submit}>
    <div class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <h1>King Jet</h1>
    <p class="muted">A private chess library. Enter the password to come in.</p>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="field" type="password" placeholder="Password" autocomplete="current-password" bind:value={password} autofocus aria-label="Password" />
    {#if message}<p class="msg">{message}</p>{/if}
    <button class="btn primary" type="submit" disabled={busy || !password}>{busy ? 'Checking…' : 'Enter'}</button>
  </form>
</div>

<style>
  .wrap {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background:
      radial-gradient(circle at 15% 20%, color-mix(in srgb, var(--hl-peach) 35%, transparent) 0 120px, transparent 121px),
      radial-gradient(circle at 85% 75%, color-mix(in srgb, var(--hl-mint) 35%, transparent) 0 160px, transparent 161px),
      var(--bg);
  }
  .gate {
    width: min(100%, 360px);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding: 2rem;
  }
  .shake {
    animation: shake 0.4s;
  }
  @keyframes shake {
    20%, 60% { transform: translateX(-6px); }
    40%, 80% { transform: translateX(6px); }
  }
  .logo {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 44px;
    height: 44px;
    border-radius: 12px;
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
  h1 {
    font-size: 1.8em;
  }
  p {
    margin: 0;
  }
  .msg {
    padding: 0.55rem 0.75rem;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--hl-peach) 28%, var(--panel));
    font-size: 0.92em;
  }
  .btn.primary {
    justify-content: center;
    padding: 0.7em;
  }
</style>
