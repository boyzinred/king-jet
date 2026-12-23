<script lang="ts">
  import { app } from '../lib/app.svelte.ts';
  import { BRUSHES, FONTS, cloneTheme, generateTheme, randomPastel, themeVars, previewFonts, type Theme } from '../lib/theme.ts';
  import { pieceImage } from '../lib/pieces.ts';
  import Board from './Board.svelte';

  const theme = $derived(app.theme);
  let seed = $state(randomPastel());
  let seedDark = $state(false);
  let importText = $state('');
  let importMsg = $state<string | null>(null);
  let confirmReset = $state(false);
  let confirmDelete = $state<string | null>(null);

  type Path = [keyof Theme, string];
  const groups: { title: string; hint: string; fields: { path: Path; label: string }[] }[] = [
    {
      title: 'Interface',
      hint: 'Page, cards and text.',
      fields: [
        { path: ['colors', 'bg'], label: 'Background' },
        { path: ['colors', 'panel'], label: 'Cards' },
        { path: ['colors', 'panelAlt'], label: 'Soft fill' },
        { path: ['colors', 'border'], label: 'Lines' },
        { path: ['colors', 'text'], label: 'Text' },
        { path: ['colors', 'muted'], label: 'Muted text' },
        { path: ['colors', 'accent'], label: 'Accent' },
        { path: ['colors', 'accentText'], label: 'Text on accent' },
      ],
    },
    {
      title: 'Board',
      hint: 'Squares and move markers.',
      fields: [
        { path: ['colors', 'boardLight'], label: 'Light squares' },
        { path: ['colors', 'boardDark'], label: 'Dark squares' },
        { path: ['colors', 'lastMove'], label: 'Last move' },
        { path: ['colors', 'selected'], label: 'Selected piece' },
        { path: ['colors', 'coordLight'], label: 'Coordinates (on light)' },
        { path: ['colors', 'coordDark'], label: 'Coordinates (on dark)' },
      ],
    },
    {
      title: 'Highlights & arrows',
      hint: 'Each colour has a meaning in the lessons.',
      fields: BRUSHES.map((b) => ({ path: ['brushes', b.name] as Path, label: `${b.label} — ${b.meaning.split(':')[0].toLowerCase()}` })),
    },
    {
      title: 'Pieces',
      hint: 'Fill and outline for the flat sets.',
      fields: [
        { path: ['pieces', 'light'], label: 'White pieces' },
        { path: ['pieces', 'lightStroke'], label: 'White outline' },
        { path: ['pieces', 'dark'], label: 'Black pieces' },
        { path: ['pieces', 'darkStroke'], label: 'Black outline' },
      ],
    },
  ];

  /** Built-in themes are read-only: the first edit makes a copy and switches to it. */
  function editable(): Theme {
    const t = app.theme;
    if (!t.builtIn) return JSON.parse(JSON.stringify(t));
    const copy = cloneTheme(t, `${t.name} · mine`);
    app.upsertTheme(copy);
    app.useTheme(copy.id);
    return copy;
  }

  function update(mut: (t: Theme) => void) {
    const t = editable();
    mut(t);
    app.upsertTheme(t);
    previewFonts(t);
  }

  function get(path: Path): string {
    return (theme[path[0]] as Record<string, string>)[path[1]];
  }
  function set(path: Path, value: string) {
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) return;
    update((t) => {
      (t[path[0]] as Record<string, string>)[path[1]] = value.toUpperCase();
    });
  }

  function createFromSeed() {
    const t = generateTheme(seed, seedDark, `${seedDark ? 'Night' : 'Pastel'} ${seed.toUpperCase()}`);
    app.upsertTheme(t);
    app.useTheme(t.id);
  }
  function surprise() {
    seed = randomPastel();
    createFromSeed();
  }
  function duplicate(t: Theme) {
    const c = cloneTheme(t);
    app.upsertTheme(c);
    app.useTheme(c.id);
  }

  function download(name: string, data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function exportOne(t: Theme) {
    const { builtIn: _b, ...rest } = t;
    download(`king-jet-theme-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, rest);
  }
  async function importFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    importMsg = app.importThemes(await f.text()) ?? 'Theme imported.';
  }
  function importPasted() {
    importMsg = app.importThemes(importText) ?? 'Theme imported.';
    if (!importMsg.startsWith("Couldn't")) importText = '';
  }

  const swatches = (t: Theme) => [t.colors.accent, t.brushes.peach, t.brushes.mint, t.brushes.rose, t.brushes.sky, t.brushes.butter];
  const previewShapes = ['e4:peach', 'd5:peach', 'c4:sky', 'f6:rose', 'g1-f3:mint', 'f6-e4:rose', 'c1-g5:sky', 'e1:butter'];
  const previewFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
</script>

<div class="settings">
  <header>
    <h1>Settings</h1>
    <p class="muted">Make King Jet look the way you like. Changes apply instantly and are saved to the cloud, so every device matches.</p>
  </header>

  <div class="layout">
    <div class="main">
      <!-- ---------- theme gallery ---------- -->
      <section class="card">
        <div class="section-head">
          <h2>Themes</h2>
          <span class="muted small">{app.allThemes.length} themes</span>
        </div>
        <div class="gallery">
          {#each app.allThemes as t (t.id)}
            <div class="theme-card" class:active={t.id === theme.id} style={Object.entries(themeVars(t)).map(([k, v]) => `${k}:${v}`).join(';')}>
              <button class="pick" onclick={() => app.useTheme(t.id)} aria-label="Use {t.name}">
                <span class="mini">
                  {#each Array(16) as _, i}<i class:d={(Math.floor(i / 4) + i) % 2 === 1}></i>{/each}
                  <img class="pc" src={pieceImage(t, 'knight', 'white').slice(5, -2)} alt="" />
                  <img class="pc b" src={pieceImage(t, 'queen', 'black').slice(5, -2)} alt="" />
                </span>
                <span class="meta">
                  <strong>{t.name}</strong>
                  <span class="sw">{#each swatches(t) as c}<i style="background:{c}"></i>{/each}</span>
                </span>
              </button>
              <div class="tactions">
                {#if t.id === theme.id}<span class="chip on">in use</span>{/if}
                {#if t.builtIn}<span class="chip">preset</span>{/if}
                <span class="grow"></span>
                <button class="btn ghost small" title="Duplicate" onclick={() => duplicate(t)}>⧉</button>
                <button class="btn ghost small" title="Export as JSON" onclick={() => exportOne(t)}>⇩</button>
                {#if !t.builtIn}
                  {#if confirmDelete === t.id}
                    <button class="btn small danger" onclick={() => { app.deleteTheme(t.id); confirmDelete = null; }}>Delete?</button>
                  {:else}
                    <button class="btn ghost small" title="Delete" onclick={() => (confirmDelete = t.id)}>✕</button>
                  {/if}
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </section>

      <!-- ---------- generator ---------- -->
      <section class="card">
        <h2>New theme from a colour</h2>
        <p class="muted small">Pick one colour you love. King Jet builds a full pastel palette around it: board, cards, text, highlights and pieces.</p>
        <div class="gen">
          <label class="seed">
            <input type="color" bind:value={seed} />
            <input class="field hex" bind:value={seed} maxlength="7" />
          </label>
          <div class="segmented">
            <button class:active={!seedDark} onclick={() => (seedDark = false)}>Light</button>
            <button class:active={seedDark} onclick={() => (seedDark = true)}>Dark</button>
          </div>
          <button class="btn primary" onclick={createFromSeed}>Create theme</button>
          <button class="btn" onclick={surprise}>🎲 Surprise me</button>
        </div>
      </section>

      <!-- ---------- editor ---------- -->
      <section class="card editor">
        <div class="section-head">
          <h2>Edit “{theme.name}”</h2>
          {#if theme.builtIn}<span class="chip">editing makes a copy</span>{/if}
        </div>

        <div class="basics">
          <label>
            <span>Name</span>
            <input class="field" value={theme.name} onchange={(e) => update((t) => (t.name = e.currentTarget.value || t.name))} />
          </label>
          <label>
            <span>Mode</span>
            <div class="segmented">
              <button class:active={!theme.dark} onclick={() => update((t) => (t.dark = false))}>Light</button>
              <button class:active={theme.dark} onclick={() => update((t) => (t.dark = true))}>Dark</button>
            </div>
          </label>
        </div>

        {#each groups as g}
          <div class="group">
            <h3>{g.title} <span class="muted small">{g.hint}</span></h3>
            <div class="colors">
              {#each g.fields as f}
                <label class="color">
                  <input type="color" value={get(f.path)} oninput={(e) => set(f.path, e.currentTarget.value)} />
                  <span class="cl">
                    <span>{f.label}</span>
                    <input class="hex-in" value={get(f.path)} maxlength="7" onchange={(e) => set(f.path, e.currentTarget.value.startsWith('#') ? e.currentTarget.value : `#${e.currentTarget.value}`)} />
                  </span>
                </label>
              {/each}
            </div>
          </div>
        {/each}

        <div class="group">
          <h3>Piece style</h3>
          <div class="pieces-row">
            {#each [['flat', 'Flat'], ['outline', 'Bold outline'], ['classic', 'Classic']] as [id, label]}
              <button class="piece-opt" class:active={theme.pieces.set === id} onclick={() => update((t) => (t.pieces.set = id as Theme['pieces']['set']))}>
                <span class="pp">
                  {#if id === 'classic'}<span class="classic-k">♞</span><span class="classic-k b">♛</span>
                  {:else}
                    <img src={pieceImage({ ...theme, pieces: { ...theme.pieces, set: id as Theme['pieces']['set'] } }, 'knight', 'white').slice(5, -2)} alt="" />
                    <img src={pieceImage({ ...theme, pieces: { ...theme.pieces, set: id as Theme['pieces']['set'] } }, 'queen', 'black').slice(5, -2)} alt="" />
                  {/if}
                </span>
                {label}
              </button>
            {/each}
          </div>
        </div>

        <div class="group">
          <h3>Typography</h3>
          <div class="fonts">
            <label><span>Headings</span>
              <select class="field" value={theme.fonts.heading} onchange={(e) => update((t) => (t.fonts.heading = e.currentTarget.value))}>
                {#each FONTS.heading as f}<option value={f}>{f}</option>{/each}
              </select>
            </label>
            <label><span>Text</span>
              <select class="field" value={theme.fonts.body} onchange={(e) => update((t) => (t.fonts.body = e.currentTarget.value))}>
                {#each FONTS.body as f}<option value={f}>{f}</option>{/each}
              </select>
            </label>
            <label><span>Moves</span>
              <select class="field" value={theme.fonts.mono} onchange={(e) => update((t) => (t.fonts.mono = e.currentTarget.value))}>
                {#each FONTS.mono as f}<option value={f}>{f}</option>{/each}
              </select>
            </label>
          </div>
        </div>

        <div class="group sliders">
          <label><span>Text size <em>{theme.fonts.size}px</em></span>
            <input type="range" min="13" max="19" value={theme.fonts.size} oninput={(e) => update((t) => (t.fonts.size = +e.currentTarget.value))} />
          </label>
          <label><span>Corner roundness <em>{theme.radius}px</em></span>
            <input type="range" min="0" max="28" value={theme.radius} oninput={(e) => update((t) => (t.radius = +e.currentTarget.value))} />
          </label>
          <label><span>Highlight strength <em>{theme.highlight}%</em></span>
            <input type="range" min="25" max="95" value={theme.highlight} oninput={(e) => update((t) => (t.highlight = +e.currentTarget.value))} />
          </label>
        </div>
      </section>

      <!-- ---------- preferences ---------- -->
      <section class="card prefs">
        <h2>Study preferences</h2>
        <label class="pref"><span><strong>Beginner notes</strong><small>Plain-language explanations under the book's text.</small></span>
          <input type="checkbox" checked={app.prefs.showNotes} onchange={(e) => app.setPref('showNotes', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Quiz me on every move</strong><small>In “Your move”, find all of your side's moves, not just the book's questions.</small></span>
          <input type="checkbox" checked={app.prefs.quizEveryMove} onchange={(e) => app.setPref('quizEveryMove', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Evaluation bar</strong><small>Shows who's better according to the engine.</small></span>
          <input type="checkbox" checked={app.prefs.showEval} onchange={(e) => app.setPref('showEval', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Engine strength</strong><small>Search depth {app.prefs.engineDepth}. Higher is stronger but slower.</small></span>
          <input type="range" min="8" max="20" value={app.prefs.engineDepth} onchange={(e) => app.setPref('engineDepth', +e.currentTarget.value)} /></label>
        <label class="pref"><span><strong>Engine replies in “What if?”</strong><small>The engine answers your moves automatically.</small></span>
          <input type="checkbox" checked={app.prefs.autoReply} onchange={(e) => app.setPref('autoReply', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Engine suggestion arrow</strong><small>Show the engine's preferred move in “What if?”.</small></span>
          <input type="checkbox" checked={app.prefs.showArrowsInExplore} onchange={(e) => app.setPref('showArrowsInExplore', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Board coordinates</strong><small>Letters and numbers on the board edge.</small></span>
          <input type="checkbox" checked={app.prefs.coords} onchange={(e) => app.setPref('coords', e.currentTarget.checked)} /></label>
        <label class="pref"><span><strong>Board size</strong><small>{app.prefs.boardSize}% of the available space.</small></span>
          <input type="range" min="60" max="100" step="5" value={app.prefs.boardSize} oninput={(e) => app.setPref('boardSize', +e.currentTarget.value)} /></label>
        <div class="pref"><span><strong>Piece animation</strong><small>How pieces glide between squares.</small></span>
          <div class="segmented">
            {#each [[0, 'Off'], [140, 'Quick'], [220, 'Smooth'], [400, 'Slow']] as [v, l]}
              <button class:active={app.prefs.animation === v} onclick={() => app.setPref('animation', v as number)}>{l}</button>
            {/each}
          </div>
        </div>
      </section>

      <!-- ---------- data ---------- -->
      <section class="card data">
        <h2>Import & data</h2>
        <div class="import">
          <label class="btn small">Import theme file <input type="file" accept="application/json,.json" hidden onchange={importFile} /></label>
          <button class="btn small" onclick={() => download('king-jet-themes.json', app.prefs.customThemes)} disabled={!app.prefs.customThemes.length}>Export all my themes</button>
        </div>
        <textarea class="field" rows="3" placeholder="…or paste theme JSON here" bind:value={importText}></textarea>
        <div class="import">
          <button class="btn small" onclick={importPasted} disabled={!importText.trim()}>Import pasted theme</button>
          {#if importMsg}<span class="muted small">{importMsg}</span>{/if}
        </div>
        <hr />
        <div class="import">
          {#if confirmReset}
            <span>Erase all progress?</span>
            <button class="btn small danger" onclick={async () => { await app.resetProgress(); confirmReset = false; }}>Yes, reset</button>
            <button class="btn small ghost" onclick={() => (confirmReset = false)}>Cancel</button>
          {:else}
            <button class="btn small" onclick={() => (confirmReset = true)}>Reset study progress</button>
          {/if}
          <button class="btn small ghost grow-right" onclick={() => app.lockSite()}>🔒 Lock this device</button>
        </div>
      </section>
    </div>

    <!-- ---------- live preview ---------- -->
    <aside class="preview">
      <div class="card">
        <p class="eyebrow">Live preview</p>
        <Board fen={previewFen} shapes={previewShapes} lastMove={['f1', 'c4']} {theme} coords={app.prefs.coords} scope="preview" />
        <div class="legend">
          {#each BRUSHES as b}<span class="lg"><i style="background: var(--hl-{b.name})"></i>{b.label}</span>{/each}
        </div>
        <div class="sample">
          <p class="callout rule">📌 Rooks, to be strong, must have a turning point on the file.</p>
          <p class="callout note">💡 A pinned piece can't do its job.</p>
          <div class="row">
            <button class="btn primary small">Reveal ▸</button>
            <button class="btn small">Hint</button>
            <span class="chip">p. 14</span>
            <span class="san">17.Nd5</span>
          </div>
        </div>
      </div>
    </aside>
  </div>
</div>

<style>
  .settings {
    max-width: 1280px;
    margin: 0 auto;
    padding: 2rem 1.75rem 3rem;
  }
  header {
    margin-bottom: 1.25rem;
  }
  header p {
    margin: 0.35rem 0 0;
  }
  h1 {
    font-size: 2em;
  }
  h2 {
    font-size: 1.25em;
    margin-bottom: 0.5rem;
  }
  h3 {
    font-size: 1em;
    margin-bottom: 0.6rem;
    font-family: var(--font-body);
    font-weight: 600;
  }
  .small {
    font-size: 0.84em;
    font-weight: 400;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 1.25rem;
    align-items: start;
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    min-width: 0;
  }
  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .gallery {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 0.75rem;
    margin-top: 0.5rem;
  }
  .theme-card {
    background: var(--bg);
    color: var(--text);
    border-radius: var(--radius);
    padding: 0.6rem;
    outline: 2px solid transparent;
    transition: outline-color 0.15s, transform 0.15s;
    font-family: var(--font-body);
  }
  .theme-card:hover {
    transform: translateY(-2px);
  }
  .theme-card.active {
    outline-color: var(--accent);
  }
  .pick {
    border: none;
    background: none;
    padding: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    text-align: left;
    color: inherit;
  }
  .mini {
    position: relative;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    border-radius: var(--radius-sm);
    overflow: hidden;
    aspect-ratio: 2 / 1;
  }
  .mini i {
    background: var(--board-light);
  }
  .mini i.d {
    background: var(--board-dark);
  }
  .mini .pc {
    position: absolute;
    width: 25%;
    left: 25%;
    top: 0;
  }
  .mini .pc.b {
    left: 50%;
    top: 50%;
  }
  .meta strong {
    display: block;
    font-family: var(--font-heading);
    font-size: 1em;
  }
  .sw {
    display: flex;
    gap: 3px;
    margin-top: 4px;
  }
  .sw i {
    width: 14px;
    height: 14px;
    border-radius: 50%;
  }
  .tactions {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-top: 0.4rem;
    min-height: 2rem;
  }
  .tactions .btn {
    color: var(--text);
  }
  .grow {
    flex: 1;
  }
  .chip.on {
    background: var(--accent);
    color: var(--accent-text);
  }
  .gen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    margin-top: 0.6rem;
  }
  .seed {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .hex {
    width: 7.5em;
    font-family: var(--font-mono);
  }
  input[type='color'] {
    width: 2.4rem;
    height: 2.4rem;
    border: none;
    border-radius: 50%;
    padding: 0;
    background: none;
    cursor: pointer;
    flex-shrink: 0;
  }
  input[type='color']::-webkit-color-swatch-wrapper {
    padding: 0;
  }
  input[type='color']::-webkit-color-swatch {
    border: 2px solid var(--border);
    border-radius: 50%;
  }
  input[type='color']::-moz-color-swatch {
    border: 2px solid var(--border);
    border-radius: 50%;
  }
  .basics {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 1rem;
    margin: 0.6rem 0 1rem;
  }
  .basics label,
  .fonts label,
  .sliders label {
    display: grid;
    gap: 0.3rem;
    font-size: 0.88em;
    font-weight: 500;
  }
  .group {
    padding-top: 1rem;
    margin-top: 1rem;
    border-top: 1px solid var(--border);
  }
  .colors {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 0.6rem 1rem;
  }
  .color {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    cursor: pointer;
  }
  .cl {
    display: grid;
    font-size: 0.86em;
    line-height: 1.25;
    min-width: 0;
  }
  .hex-in {
    border: none;
    background: transparent;
    font-family: var(--font-mono);
    color: var(--muted);
    font-size: 0.92em;
    padding: 0;
    width: 6.5em;
  }
  .hex-in:focus {
    outline: none;
    color: var(--text);
  }
  .pieces-row {
    display: flex;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .piece-opt {
    border: 2px solid var(--border);
    background: var(--panel);
    border-radius: var(--radius);
    padding: 0.5rem 0.9rem 0.6rem;
    display: grid;
    justify-items: center;
    gap: 0.2rem;
    font-size: 0.86em;
    font-weight: 500;
    min-width: 110px;
  }
  .piece-opt.active {
    border-color: var(--accent);
  }
  .pp {
    display: flex;
    background: var(--board-light);
    border-radius: var(--radius-sm);
    padding: 2px 6px;
  }
  .pp img {
    width: 38px;
    height: 38px;
  }
  .classic-k {
    font-size: 30px;
    line-height: 38px;
    color: #fff;
    -webkit-text-stroke: 1px #333;
  }
  .classic-k.b {
    color: #222;
  }
  .fonts {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
  }
  .sliders {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
  }
  .sliders em {
    font-style: normal;
    color: var(--muted);
    font-family: var(--font-mono);
    font-size: 0.92em;
  }
  input[type='range'] {
    accent-color: var(--accent);
    width: 100%;
  }
  input[type='checkbox'] {
    accent-color: var(--accent);
    width: 1.15rem;
    height: 1.15rem;
  }
  .prefs {
    display: flex;
    flex-direction: column;
  }
  .pref {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    padding: 0.7rem 0;
    border-top: 1px solid var(--border);
  }
  .pref:first-of-type {
    border-top: none;
  }
  .pref > span {
    display: grid;
  }
  .pref small {
    color: var(--muted);
    font-size: 0.85em;
  }
  .pref input[type='range'] {
    width: 160px;
  }
  .data textarea {
    margin: 0.6rem 0;
    font-family: var(--font-mono);
    font-size: 0.85em;
    resize: vertical;
  }
  .import {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .grow-right {
    margin-left: auto;
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 1rem 0;
  }
  .btn.danger {
    background: color-mix(in srgb, var(--hl-rose) 45%, var(--panel));
  }
  .preview {
    position: sticky;
    top: 0;
  }
  .eyebrow {
    margin: 0 0 0.6rem;
    font-size: 0.78em;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.8rem;
    margin: 0.75rem 0;
    font-size: 0.82em;
    color: var(--muted);
  }
  .lg {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
  }
  .lg i {
    width: 10px;
    height: 10px;
    border-radius: 3px;
  }
  .sample {
    display: grid;
    gap: 0.5rem;
  }
  .callout {
    margin: 0;
    padding: 0.55rem 0.75rem;
    border-radius: var(--radius-sm);
    font-size: 0.9em;
  }
  .callout.rule {
    background: color-mix(in srgb, var(--hl-butter) 26%, var(--panel));
  }
  .callout.note {
    background: color-mix(in srgb, var(--hl-sky) 20%, var(--panel));
  }
  .row {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
  }
  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: 1fr;
    }
    .preview {
      position: static;
      order: -1;
    }
    .fonts,
    .sliders {
      grid-template-columns: 1fr;
    }
  }
</style>
