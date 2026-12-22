<script lang="ts">
  import { app } from '../lib/app.svelte.ts';

  let email = $state('');
  let password = $state('');
  let creating = $state(false);
  let busy = $state(false);
  let message = $state<string | null>(null);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    message = creating ? await app.signUp(email, password) : await app.signIn(email, password);
    busy = false;
  }
</script>

<div class="wrap">
  <form class="card login" onsubmit={submit}>
    <div class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <h1>King Jet</h1>
    <p class="muted">A private study companion for your chess books. Sign in to open your library.</p>
    <label>
      <span>Email</span>
      <input class="field" type="email" autocomplete="email" bind:value={email} required />
    </label>
    <label>
      <span>Password</span>
      <input class="field" type="password" autocomplete={creating ? 'new-password' : 'current-password'} minlength="6" bind:value={password} required />
    </label>
    {#if message}<p class="msg">{message}</p>{/if}
    <button class="btn primary" type="submit" disabled={busy}>{busy ? '…' : creating ? 'Create account' : 'Sign in'}</button>
    <button class="btn ghost small" type="button" onclick={() => { creating = !creating; message = null; }}>
      {creating ? 'I already have an account' : 'First time here? Create an account'}
    </button>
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
  .login {
    width: min(100%, 380px);
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    padding: 2rem;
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
  label {
    display: grid;
    gap: 0.3rem;
    font-size: 0.9em;
    font-weight: 500;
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
