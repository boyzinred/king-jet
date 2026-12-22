// Application state (Svelte 5 runes): routing, content, study navigation,
// the three study modes, settings and progress (local + Supabase sync).
import { Chess } from 'chess.js';
import { SvelteSet } from 'svelte/reactivity';
import type { Session } from '@supabase/supabase-js';
import type { Lesson, Section } from './types.ts';
import { compileLesson, mainChild, pathTo, findNode, mainline, walk, type Node } from './study.ts';
import { loadContent, ContentError, usesLocalContent, type Outline } from './content.ts';
import { supabase } from './supabase.ts';
import { PRESETS, applyTheme, normaliseTheme, type Theme } from './theme.ts';
import { engine, type Evaluation } from './engine.ts';

export type Mode = 'watch' | 'play' | 'explore';
export type View = 'home' | 'study' | 'settings';

export interface Prefs {
  themeId: string;
  customThemes: Theme[];
  coords: boolean;
  animation: number;
  showEval: boolean;
  engineDepth: number;
  quizEveryMove: boolean;
  showNotes: boolean;
  autoReply: boolean;
  boardSize: number;
  showArrowsInExplore: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  themeId: 'paper-pastel',
  customThemes: [],
  coords: true,
  animation: 220,
  showEval: true,
  engineDepth: 14,
  quizEveryMove: false,
  showNotes: true,
  autoReply: true,
  boardSize: 100,
  showArrowsInExplore: true,
};

export interface SectionProgress {
  done: boolean;
  solved: string[];
  furthest: number;
  total: number;
  updated: number;
}

interface ExploreMove {
  fen: string;
  san: string;
  lastMove: [string, string];
}

const LS_PREFS = 'king-jet:prefs';
const LS_PROGRESS = 'king-jet:progress';

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

class AppState {
  // ----- session & content -----
  session = $state<Session | null>(null);
  authReady = $state(false);
  loading = $state(false);
  contentError = $state<{ message: string; kind: string } | null>(null);
  outline = $state<Outline | null>(null);
  lessons = $state<Lesson[]>([]);
  private compiled = new Map<string, Map<string, Node>>();

  // ----- routing -----
  view = $state<View>('home');
  lessonId = $state<string | null>(null);
  sectionId = $state<string | null>(null);

  // ----- study -----
  nodeId = $state('root');
  mode = $state<Mode>('watch');
  flipped = $state(false);
  quiz = $state<{ nodeId: string; tries: number; hints: number; message: string; tone: 'info' | 'good' | 'bad'; reveal: boolean } | null>(null);
  revealed = new SvelteSet<string>();
  explore = $state<{ base: string; moves: ExploreMove[]; thinking: boolean } | null>(null);
  evaluation = $state<Evaluation | null>(null);
  wrongFlash = $state<{ fen: string; lastMove: [string, string] } | null>(null);

  // ----- settings & progress -----
  prefs = $state<Prefs>(readLS(LS_PREFS, DEFAULT_PREFS));
  progress = $state<Record<string, SectionProgress>>(readLS(LS_PROGRESS, {}));
  syncState = $state<'local' | 'syncing' | 'synced' | 'error'>('local');
  private syncTimer: ReturnType<typeof setTimeout> | undefined;

  // ===== derived =====
  get lesson(): Lesson | undefined {
    return this.lessons.find((l) => l.id === this.lessonId);
  }
  get section(): Section | undefined {
    return this.lesson?.sections.find((s) => s.id === this.sectionId);
  }
  get root(): Node | undefined {
    if (!this.lessonId || !this.sectionId) return undefined;
    return this.compiled.get(this.lessonId)?.get(this.sectionId);
  }
  get node(): Node | undefined {
    const root = this.root;
    if (!root) return undefined;
    return findNode(root, this.nodeId) ?? root;
  }
  get next(): Node | undefined {
    const n = this.node;
    return n ? mainChild(n) : undefined;
  }
  get orientation(): 'white' | 'black' {
    const base = this.section?.orientation ?? 'white';
    return this.flipped ? (base === 'white' ? 'black' : 'white') : base;
  }
  /** The side the reader "plays" in Your-move mode. */
  get userColor(): 'w' | 'b' {
    return (this.section?.orientation ?? 'white') === 'white' ? 'w' : 'b';
  }
  get theme(): Theme {
    return this.allThemes.find((t) => t.id === this.prefs.themeId) ?? PRESETS[0];
  }
  get allThemes(): Theme[] {
    return [...PRESETS, ...this.prefs.customThemes];
  }
  /** Position shown on the board. */
  get boardFen(): string {
    if (this.wrongFlash) return this.wrongFlash.fen;
    if (this.mode === 'explore' && this.explore) return this.explore.moves.at(-1)?.fen ?? this.explore.base;
    return this.node?.fen ?? '8/8/8/8/8/8/8/8 w - - 0 1';
  }
  get boardLastMove(): [string, string] | undefined {
    if (this.wrongFlash) return this.wrongFlash.lastMove;
    if (this.mode === 'explore' && this.explore?.moves.length) return this.explore.moves.at(-1)!.lastMove;
    return this.node?.lastMove;
  }
  /** Whether the board accepts moves right now, and for which colour. */
  get movableColor(): 'white' | 'black' | 'both' | null {
    const n = this.node;
    if (!n || n.staticPos) return null;
    if (this.mode === 'explore') {
      const turn = this.boardFen.split(' ')[1];
      if (this.explore?.thinking) return null;
      return turn === 'w' ? 'white' : 'black';
    }
    if (this.mode === 'play' && this.awaitingUserMove) return this.userColor === 'w' ? 'white' : 'black';
    return null;
  }
  /** In Your-move mode: is the next book move one the reader should find? */
  get awaitingUserMove(): boolean {
    const n = this.node, next = this.next;
    if (!n || !next?.san || n.staticPos || this.wrongFlash) return false;
    if (n.fen.split(' ')[1] !== this.userColor) return false;
    return !!next.step.quiz || this.prefs.quizEveryMove;
  }
  get path(): Node[] {
    const n = this.node;
    return n ? pathTo(n) : [];
  }
  get sectionList(): { lesson: Lesson; section: Section }[] {
    return this.lessons.flatMap((lesson) => lesson.sections.map((section) => ({ lesson, section })));
  }

  // ===== boot =====
  async init() {
    applyTheme(this.theme);
    window.addEventListener('hashchange', () => this.readHash());
    if (usesLocalContent) {
      this.authReady = true;
      await this.load();
    } else if (supabase) {
      const { data } = await supabase.auth.getSession();
      this.session = data.session;
      this.authReady = true;
      supabase.auth.onAuthStateChange((_e, s) => {
        const had = !!this.session;
        this.session = s;
        if (s && !had) void this.afterLogin();
        if (!s) {
          this.lessons = [];
          this.outline = null;
        }
      });
      if (this.session) await this.afterLogin();
    } else {
      this.authReady = true;
      this.contentError = { message: 'Supabase is not configured for this build.', kind: 'network' };
    }
    this.readHash();
  }

  private async afterLogin() {
    await Promise.all([this.load(), this.pullRemote()]);
    this.readHash();
  }

  async load() {
    this.loading = true;
    this.contentError = null;
    try {
      const c = await loadContent();
      this.outline = c.outline;
      this.lessons = c.lessons;
      this.compiled.clear();
      for (const l of c.lessons) this.compiled.set(l.id, compileLesson(l));
    } catch (e) {
      this.contentError = e instanceof ContentError ? { message: e.message, kind: e.kind } : { message: String(e), kind: 'network' };
    } finally {
      this.loading = false;
    }
  }

  async signIn(email: string, password: string) {
    if (!supabase) return 'Supabase is not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error?.message ?? null;
  }
  async signUp(email: string, password: string) {
    if (!supabase) return 'Supabase is not configured.';
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: location.href.split('#')[0] },
    });
    if (error) return error.message;
    return data.session ? null : 'Check your inbox to confirm your email, then sign in.';
  }
  async signOut() {
    await supabase?.auth.signOut();
    location.hash = '#/';
  }

  // ===== routing =====
  readHash() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'settings') {
      this.view = 'settings';
      return;
    }
    if (parts[0] === 'l' && parts[1]) {
      const lesson = this.lessons.find((l) => l.id === parts[1]);
      if (!lesson) {
        this.view = 'home';
        return;
      }
      const section = lesson.sections.find((s) => s.id === parts[2]) ?? lesson.sections[0];
      if (this.lessonId !== lesson.id || this.sectionId !== section.id) this.openSection(lesson.id, section.id, false);
      this.view = 'study';
      return;
    }
    this.view = 'home';
  }

  go(hash: string) {
    if (location.hash === hash) this.readHash();
    else location.hash = hash;
  }

  openSection(lessonId: string, sectionId: string, push = true) {
    this.lessonId = lessonId;
    this.sectionId = sectionId;
    this.nodeId = 'root';
    this.quiz = null;
    this.wrongFlash = null;
    this.explore = null;
    if (this.mode === 'explore') this.mode = 'watch';
    this.flipped = false;
    if (push) this.go(`#/l/${lessonId}/${sectionId}`);
    this.onPositionChanged();
  }

  // ===== navigation =====
  goTo(node: Node | undefined) {
    if (!node) return;
    this.nodeId = node.id;
    this.quiz = null;
    this.wrongFlash = null;
    this.onPositionChanged();
  }
  forward() {
    if (this.mode === 'explore') return;
    const next = this.next;
    if (!next) return;
    if (this.mode === 'watch' && next.step.quiz && !this.revealed.has(next.id) && this.quiz?.nodeId !== next.id) {
      // First press shows the question; the second reveals the answer.
      this.quiz = { nodeId: next.id, tries: 0, hints: 0, message: '', tone: 'info', reveal: false };
      return;
    }
    if (next.step.quiz) this.revealed.add(next.id);
    this.goTo(next);
  }
  back() {
    if (this.mode === 'explore' && this.explore) {
      if (this.explore.moves.length) this.explore.moves = this.explore.moves.slice(0, -1);
      this.onPositionChanged();
      return;
    }
    if (this.quiz && this.mode === 'watch') {
      this.quiz = null;
      return;
    }
    this.goTo(this.node?.parent ?? undefined);
  }
  toStart() {
    this.goTo(this.root);
  }
  toEnd() {
    const root = this.root;
    if (!root) return;
    let n = this.node ?? root;
    for (let c = mainChild(n); c; c = mainChild(c)) n = c;
    this.goTo(n);
  }
  nextSection() {
    const list = this.sectionList;
    const i = list.findIndex((x) => x.section.id === this.sectionId);
    const nx = list[i + 1];
    if (nx) this.openSection(nx.lesson.id, nx.section.id);
  }
  prevSection() {
    const list = this.sectionList;
    const i = list.findIndex((x) => x.section.id === this.sectionId);
    const pv = list[i - 1];
    if (pv) this.openSection(pv.lesson.id, pv.section.id);
  }

  setMode(mode: Mode) {
    if (mode === this.mode) return;
    this.quiz = null;
    this.wrongFlash = null;
    if (mode === 'explore') {
      const n = this.node;
      if (!n || n.staticPos) return;
      this.explore = { base: n.fen, moves: [], thinking: false };
    } else {
      this.explore = null;
    }
    this.mode = mode;
    this.onPositionChanged();
  }

  // ===== moves from the board =====
  onBoardMove(from: string, to: string) {
    const fen = this.boardFen;
    const chess = new Chess(fen);
    let san: string;
    let move;
    try {
      move = chess.move({ from, to, promotion: 'q' });
      san = move.san;
    } catch {
      return;
    }
    if (this.mode === 'explore' && this.explore) {
      this.explore.moves = [...this.explore.moves, { fen: chess.fen(), san, lastMove: [from, to] }];
      this.onPositionChanged();
      if (this.prefs.autoReply && !chess.isGameOver()) void this.engineReply();
      return;
    }
    if (this.mode === 'play') this.checkAnswer(san, chess.fen(), [from, to]);
  }

  private checkAnswer(san: string, fenAfter: string, lastMove: [string, string]) {
    const n = this.node, next = this.next;
    if (!n || !next?.san) return;
    const q = next.step.quiz;
    const strip = (s: string) => s.replace(/[+#!?]/g, '');
    const accepted = [next.san, ...(q?.answers ?? [])].map(strip);
    const prev = this.quiz?.nodeId === next.id ? this.quiz : { nodeId: next.id, tries: 0, hints: 0, message: '', tone: 'info' as const, reveal: false };
    if (accepted.includes(strip(san))) {
      this.markSolved(next);
      this.goTo(next);
      this.quiz = { ...prev, nodeId: next.id, message: prev.tries === 0 ? 'Correct — that’s the book move!' : 'Got it!', tone: 'good' };
      return;
    }
    // A wrong move: show it briefly, explain if the book discusses it, then reset.
    const side = n.children.find((c) => c.san && strip(c.san) === strip(san));
    const feedback = q?.feedback?.[san] ?? q?.feedback?.[strip(san)] ?? (side ? side.step.text ?? `The book looks at ${side.label} as a side line.` : null);
    const hints = q?.hints ?? [];
    const tries = prev.tries + 1;
    const hintIdx = Math.min(tries, hints.length);
    const message = feedback ?? (hintIdx > 0 && hints[hintIdx - 1] ? `Not quite. Hint: ${hints[hintIdx - 1]}` : 'Not quite — try another move.');
    this.quiz = { nodeId: next.id, tries, hints: hintIdx, message, tone: 'bad', reveal: tries >= 2 };
    this.wrongFlash = { fen: fenAfter, lastMove };
    setTimeout(() => {
      this.wrongFlash = null;
    }, 900);
  }

  showAnswer() {
    const next = this.next;
    if (!next) return;
    this.revealed.add(next.id);
    this.goTo(next);
    this.quiz = { nodeId: next.id, tries: 0, hints: 0, message: `The book move was ${next.label}.`, tone: 'info', reveal: false };
  }
  showHint() {
    const next = this.next;
    const hints = next?.step.quiz?.hints ?? [];
    if (!next) return;
    const cur = this.quiz?.nodeId === next.id ? this.quiz : { nodeId: next.id, tries: 0, hints: 0, message: '', tone: 'info' as const, reveal: false };
    const h = Math.min(cur.hints + 1, hints.length);
    this.quiz = { ...cur, hints: h, message: hints[h - 1] ? `Hint: ${hints[h - 1]}` : 'No more hints — try “Show me”.', tone: 'info', reveal: h >= hints.length };
  }

  // ===== engine =====
  private evalToken = 0;
  onPositionChanged() {
    this.recordProgress();
    const fen = this.boardFen;
    const node = this.node;
    const wanted = this.prefs.showEval || this.mode === 'explore';
    if (!wanted || !node || (node.staticPos && this.mode !== 'explore')) {
      this.evaluation = null;
      engine.stop();
      return;
    }
    const token = ++this.evalToken;
    this.evaluation = null;
    void engine.analyse(fen, this.prefs.engineDepth, (e) => {
      if (token === this.evalToken) this.evaluation = e;
    });
  }

  private async engineReply() {
    if (!this.explore) return;
    this.explore.thinking = true;
    const fen = this.boardFen;
    const token = ++this.evalToken;
    const result = await engine.analyse(fen, Math.min(this.prefs.engineDepth, 12), (e) => {
      if (token === this.evalToken) this.evaluation = e;
    });
    if (!this.explore || token !== this.evalToken) return;
    this.explore.thinking = false;
    const uci = result?.pv[0];
    if (!uci) return;
    const chess = new Chess(fen);
    try {
      const mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' });
      this.explore.moves = [...this.explore.moves, { fen: chess.fen(), san: mv.san, lastMove: [mv.from, mv.to] }];
      this.onPositionChanged();
    } catch {
      /* engine move did not apply: ignore */
    }
  }

  exploreUndo(count = 1) {
    if (!this.explore) return;
    this.explore.moves = this.explore.moves.slice(0, Math.max(0, this.explore.moves.length - count));
    this.onPositionChanged();
  }
  exploreReset() {
    if (!this.explore) return;
    this.explore.moves = [];
    this.onPositionChanged();
  }
  /** Plays the engine's suggested move for the side to move. */
  async exploreEngineMove() {
    await this.engineReply();
  }

  // ===== progress =====
  private markSolved(node: Node) {
    const sid = this.sectionId;
    if (!sid) return;
    const p = this.progress[sid] ?? { done: false, solved: [], furthest: 0, total: 0, updated: 0 };
    if (!p.solved.includes(node.label)) p.solved = [...p.solved, node.label];
    p.updated = Date.now();
    this.progress = { ...this.progress, [sid]: p };
    this.saveProgress();
  }

  private recordProgress() {
    const sid = this.sectionId, root = this.root, node = this.node;
    if (!sid || !root || !node) return;
    const line = mainline(root);
    const idx = line.indexOf(node);
    const p = this.progress[sid] ?? { done: false, solved: [], furthest: 0, total: line.length, updated: 0 };
    const isReview = this.section?.kind === 'review';
    const furthest = Math.max(p.furthest, idx);
    const done = p.done || isReview || (idx >= 0 && idx === line.length - 1);
    if (furthest === p.furthest && done === p.done && p.total === line.length) return;
    this.progress = { ...this.progress, [sid]: { ...p, furthest, done, total: line.length, updated: Date.now() } };
    this.saveProgress();
  }

  sectionPercent(sectionId: string): number {
    const p = this.progress[sectionId];
    if (!p) return 0;
    if (p.done) return 100;
    return p.total > 1 ? Math.round((p.furthest / (p.total - 1)) * 100) : 0;
  }
  lessonPercent(lesson: Lesson): number {
    const ids = lesson.sections.map((s) => s.id);
    return Math.round(ids.reduce((a, id) => a + this.sectionPercent(id), 0) / ids.length);
  }
  quizCount(sectionId: string, lessonId: string): { solved: number; total: number } {
    const root = this.compiled.get(lessonId)?.get(sectionId);
    let total = 0;
    if (root) walk(root, (n) => { if (n.step.quiz && n.depth === 0) total++; });
    return { solved: this.progress[sectionId]?.solved.length ?? 0, total };
  }
  resetProgress() {
    this.progress = {};
    this.saveProgress();
  }

  private saveProgress() {
    localStorage.setItem(LS_PROGRESS, JSON.stringify(this.progress));
    this.queueSync();
  }

  // ===== settings =====
  savePrefs() {
    localStorage.setItem(LS_PREFS, JSON.stringify(this.prefs));
    applyTheme(this.theme);
    this.queueSync();
  }
  setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    this.prefs = { ...this.prefs, [key]: value };
    this.savePrefs();
    if (key === 'showEval' || key === 'engineDepth') this.onPositionChanged();
  }
  useTheme(id: string) {
    this.setPref('themeId', id);
  }
  upsertTheme(t: Theme) {
    const list = this.prefs.customThemes.filter((x) => x.id !== t.id);
    const i = this.prefs.customThemes.findIndex((x) => x.id === t.id);
    if (i >= 0) list.splice(i, 0, t);
    else list.push(t);
    this.prefs = { ...this.prefs, customThemes: list };
    this.savePrefs();
  }
  deleteTheme(id: string) {
    this.prefs = {
      ...this.prefs,
      customThemes: this.prefs.customThemes.filter((t) => t.id !== id),
      themeId: this.prefs.themeId === id ? PRESETS[0].id : this.prefs.themeId,
    };
    this.savePrefs();
  }
  importThemes(json: string): string | null {
    try {
      const data = JSON.parse(json);
      const list: Partial<Theme>[] = Array.isArray(data) ? data : [data];
      for (const t of list) this.upsertTheme(normaliseTheme({ ...t, id: `custom-${Math.random().toString(36).slice(2, 9)}` }));
      return null;
    } catch (e) {
      return `Couldn't read that theme: ${(e as Error).message}`;
    }
  }

  // ===== sync with Supabase =====
  private queueSync() {
    if (!supabase || !this.session) return;
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => void this.pushRemote(), 1200);
  }

  private async pushRemote() {
    if (!supabase || !this.session) return;
    this.syncState = 'syncing';
    const user_id = this.session.user.id;
    const progressRows = Object.entries(this.progress).map(([section_id, data]) => ({
      user_id,
      section_id,
      lesson_id: this.lessons.find((l) => l.sections.some((s) => s.id === section_id))?.id ?? 'unknown',
      data,
      updated_at: new Date(data.updated || Date.now()).toISOString(),
    }));
    const [a, b] = await Promise.all([
      supabase.from('settings').upsert({ user_id, data: this.prefs, updated_at: new Date().toISOString() }),
      progressRows.length ? supabase.from('progress').upsert(progressRows) : Promise.resolve({ error: null }),
    ]);
    this.syncState = a.error || b.error ? 'error' : 'synced';
  }

  private async pullRemote() {
    if (!supabase || !this.session) return;
    this.syncState = 'syncing';
    const [s, p] = await Promise.all([
      supabase.from('settings').select('data').maybeSingle(),
      supabase.from('progress').select('section_id, data'),
    ]);
    if (s.error || p.error) {
      this.syncState = 'error';
      return;
    }
    if (s.data?.data) {
      this.prefs = { ...DEFAULT_PREFS, ...this.prefs, ...(s.data.data as Partial<Prefs>) };
      localStorage.setItem(LS_PREFS, JSON.stringify(this.prefs));
      applyTheme(this.theme);
    }
    const merged = { ...this.progress };
    for (const row of p.data ?? []) {
      const remote = row.data as SectionProgress;
      const local = merged[row.section_id];
      if (!local || (remote.updated ?? 0) > (local.updated ?? 0)) merged[row.section_id] = remote;
    }
    this.progress = merged;
    localStorage.setItem(LS_PROGRESS, JSON.stringify(merged));
    this.syncState = 'synced';
    this.queueSync();
  }
}

export const app = new AppState();
