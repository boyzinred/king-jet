// Application state (Svelte 5 runes): password lock, library routing, study
// navigation, the three study modes, and settings/progress synced to Supabase.
//
// Storage: progress and preferences live on the server and in memory only.
// localStorage holds just two things: the session key (so the password isn't
// asked for on every visit) and the active theme (so the page doesn't flash
// the default colours before the server answers).
import { Chess } from 'chess.js';
import { SvelteSet } from 'svelte/reactivity';
import type { Lesson, Section } from './types.ts';
import { compileLesson, mainChild, pathTo, findNode, mainline, walk, type Node } from './study.ts';
import { loadLibrary, usesLocalContent } from './content.ts';
import * as api from './api.ts';
import type { BookMeta } from './api.ts';
import { PRESETS, applyTheme, normaliseTheme, type Theme } from './theme.ts';
import { engine, type Evaluation } from './engine.ts';

export type Mode = 'watch' | 'play' | 'explore';
export type View = 'library' | 'book' | 'study';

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
  showSideLines: boolean;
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
  showSideLines: true,
};

export interface SectionProgress {
  done: boolean;
  solved: string[];
  furthest: number;
  total: number;
  updated: number;
  /** Where you left off (node path labels are unstable; use the main-line index). */
  at?: number;
}

interface ExploreMove {
  fen: string;
  san: string;
  lastMove: [string, string];
}

const LS_THEME = 'king-jet:theme';

class AppState {
  // ----- lock & content -----
  locked = $state(true);
  booting = $state(true);
  loading = $state(false);
  error = $state<string | null>(null);
  books = $state<BookMeta[]>([]);
  lessonsByBook = $state<Record<string, Lesson[]>>({});
  private compiled = new Map<string, Map<string, Node>>();

  // ----- routing -----
  view = $state<View>('library');
  bookId = $state<string | null>(null);
  lessonId = $state<string | null>(null);
  sectionId = $state<string | null>(null);
  settingsOpen = $state(false);

  // ----- study -----
  nodeId = $state('root');
  mode = $state<Mode>('watch');
  playFurthest = $state(0);
  flipped = $state(false);
  quiz = $state<{ nodeId: string; tries: number; hints: number; message: string; tone: 'info' | 'good' | 'bad'; reveal: boolean } | null>(null);
  revealed = new SvelteSet<string>();
  explore = $state<{ base: string; moves: ExploreMove[]; thinking: boolean } | null>(null);
  evaluation = $state<Evaluation | null>(null);
  wrongFlash = $state<{ fen: string; lastMove: [string, string] } | null>(null);
  moveBadge = $state<{ square: string; kind: 'right' | 'wrong' } | null>(null);
  private feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  // ----- settings & progress (server-backed) -----
  prefs = $state<Prefs>({ ...DEFAULT_PREFS });
  progress = $state<Record<string, SectionProgress>>({});
  syncState = $state<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  private dirtyPrefs = false;
  private dirtySections = new Set<string>();
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = 2000;

  // ===== derived =====
  get book(): BookMeta | undefined {
    return this.books.find((b) => b.id === this.bookId);
  }
  get lessons(): Lesson[] {
    return (this.bookId && this.lessonsByBook[this.bookId]) || [];
  }
  get lesson(): Lesson | undefined {
    return this.lessons.find((l) => l.id === this.lessonId);
  }
  get section(): Section | undefined {
    return this.lesson?.sections.find((s) => s.id === this.sectionId);
  }
  get root(): Node | undefined {
    if (!this.bookId || !this.lessonId || !this.sectionId) return undefined;
    return this.compiled.get(`${this.bookId}/${this.lessonId}`)?.get(this.sectionId);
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
  get movableColor(): 'white' | 'black' | null {
    const n = this.node;
    if (!n || n.staticPos) return null;
    if (this.mode === 'explore') {
      if (this.explore?.thinking) return null;
      return this.boardFen.split(' ')[1] === 'w' ? 'white' : 'black';
    }
    if (this.mode === 'play' && this.awaitingUserMove) return this.userColor === 'w' ? 'white' : 'black';
    return null;
  }
  /** Index of the current node along the main line (-1 if in a side line). */
  get playIndex(): number {
    if (!this.root || !this.node) return -1;
    return mainline(this.root).indexOf(this.node);
  }
  /** True in Your-move mode when the reader has stepped back before their current position. */
  get isPlaySteppedBack(): boolean {
    return this.mode === 'play' && this.playIndex >= 0 && this.playIndex < this.playFurthest;
  }
  /** In Your-move mode: is the next book move one the reader should find? */
  get awaitingUserMove(): boolean {
    const n = this.node, next = this.next;
    if (!n || !next?.san || n.staticPos || this.wrongFlash || this.isPlaySteppedBack) return false;
    return n.fen.split(' ')[1] === this.userColor;
  }
  get path(): Node[] {
    const n = this.node;
    return n ? pathTo(n) : [];
  }
  get sectionList(): { lesson: Lesson; section: Section }[] {
    return this.lessons.flatMap((lesson) => lesson.sections.map((section) => ({ lesson, section })));
  }
  key(sectionId: string, bookId = this.bookId): string {
    return `${bookId}/${sectionId}`;
  }

  // ===== boot & lock =====
  async init() {
    // Only the cached theme is read locally; everything else comes from the server.
    try {
      const cached = localStorage.getItem(LS_THEME);
      applyTheme(cached ? normaliseTheme(JSON.parse(cached)) : PRESETS[0]);
    } catch {
      applyTheme(PRESETS[0]);
    }
    // Clean up storage used by earlier versions.
    ['king-jet:prefs', 'king-jet:progress'].forEach((k) => localStorage.removeItem(k));
    for (const k of Object.keys(localStorage)) if (k.startsWith('king-jet-auth')) localStorage.removeItem(k);

    window.addEventListener('hashchange', () => this.readHash());
    window.addEventListener('pagehide', () => this.flush(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.flush(true);
    });

    if (usesLocalContent || api.getToken()) {
      this.locked = false;
      await this.load();
    }
    this.booting = false;
    this.readHash();
  }

  async unlock(password: string): Promise<string | null> {
    try {
      const ok = await api.unlock(password);
      if (!ok) return 'That password isn’t right.';
    } catch (e) {
      return (e as Error).message;
    }
    this.locked = false;
    await this.load();
    this.readHash();
    return null;
  }

  async lockSite() {
    await this.flush();
    await api.lock();
    this.relock();
  }

  private relock() {
    this.locked = true;
    this.books = [];
    this.lessonsByBook = {};
    this.compiled.clear();
    this.settingsOpen = false;
  }

  async load() {
    this.loading = true;
    this.error = null;
    try {
      const [lib, state] = await Promise.all([
        loadLibrary(),
        usesLocalContent ? Promise.resolve(null) : api.getState(),
      ]);
      const byBook: Record<string, Lesson[]> = {};
      this.compiled.clear();
      for (const { bookId, lesson } of lib.lessons) {
        (byBook[bookId] ??= []).push(lesson);
        this.compiled.set(`${bookId}/${lesson.id}`, compileLesson(lesson));
      }
      this.books = lib.books;
      this.lessonsByBook = byBook;
      if (state) {
        this.prefs = { ...DEFAULT_PREFS, ...(state.prefs as Partial<Prefs>) };
        this.progress = state.progress as Record<string, SectionProgress>;
        this.applyPrefsTheme();
        this.syncState = 'saved';
      }
    } catch (e) {
      if (e instanceof api.LockedError) this.relock();
      else this.error = (e as Error).message;
    } finally {
      this.loading = false;
    }
  }

  // ===== routing =====
  readHash() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'b' && parts[1]) {
      const book = this.books.find((b) => b.id === parts[1]);
      if (!book) {
        if (!this.loading && this.books.length) this.view = 'library';
        return;
      }
      this.bookId = book.id;
      if (!parts[2]) {
        this.view = 'book';
        return;
      }
      const lesson = this.lessons.find((l) => l.id === parts[2]);
      if (!lesson) {
        this.view = 'book';
        return;
      }
      const section = lesson.sections.find((s) => s.id === parts[3]) ?? lesson.sections[0];
      if (this.lessonId !== lesson.id || this.sectionId !== section.id) this.openSection(lesson.id, section.id, false);
      this.view = 'study';
      return;
    }
    this.view = 'library';
  }

  go(hash: string) {
    if (location.hash === hash) this.readHash();
    else location.hash = hash;
  }

  openSection(lessonId: string, sectionId: string, push = true) {
    this.lessonId = lessonId;
    this.sectionId = sectionId;
    this.quiz = null;
    this.clearFeedback();
    this.explore = null;
    if (this.mode === 'explore') this.mode = 'watch';
    this.flipped = false;
    // Resume where you left off in this section.
    const at = this.progress[this.key(sectionId)]?.at ?? 0;
    const line = this.root ? mainline(this.root) : [];
    const idx = Math.min(at, Math.max(0, line.length - 1));
    this.nodeId = line[idx]?.id ?? 'root';
    this.playFurthest = idx;
    if (push) this.go(`#/b/${this.bookId}/${lessonId}/${sectionId}`);
    this.onPositionChanged();
  }

  // ===== navigation =====
  /** Free navigation (Watch / What if). Your-move mode only moves through `continuePlay`. */
  goTo(node: Node | undefined) {
    if (!node) return;
    if (this.mode === 'play' && !this.path.includes(node)) return;
    this.jump(node);
  }
  private clearFeedback() {
    clearTimeout(this.feedbackTimer);
    this.feedbackTimer = undefined;
    this.wrongFlash = null;
    this.moveBadge = null;
  }
  private jump(node: Node) {
    this.nodeId = node.id;
    this.quiz = null;
    this.clearFeedback();
    if (this.mode === 'explore') {
      this.explore = { base: node.fen, moves: [], thinking: false };
    }
    this.onPositionChanged();
  }
  get canNavigate(): boolean {
    return this.mode === 'watch';
  }
  get canBack(): boolean {
    if (this.mode === 'explore') return (this.explore?.moves.length ?? 0) > 0 || !!this.node?.parent;
    if (this.mode === 'play') return !!this.node?.parent;
    return !!this.node?.parent || !!this.quiz;
  }
  get canForward(): boolean {
    if (this.mode === 'watch' || this.mode === 'explore') return !!this.next;
    if (this.mode === 'play') return this.isPlaySteppedBack && !!this.next;
    return false;
  }
  get canToStart(): boolean {
    if (this.mode === 'explore') return !!this.node?.parent || (this.explore?.moves.length ?? 0) > 0;
    return (this.mode === 'watch' || this.mode === 'play') && !!this.node?.parent;
  }
  get canToEnd(): boolean {
    if (this.mode === 'watch' || this.mode === 'explore') return !!this.next;
    if (this.mode === 'play') return this.isPlaySteppedBack;
    return false;
  }
  forward() {
    if (this.mode === 'play') {
      if (!this.isPlaySteppedBack) return;
      const next = this.next;
      if (next) this.jump(next);
      return;
    }
    if (this.mode === 'explore') {
      if (this.next) this.jump(this.next);
      return;
    }
    if (!this.canNavigate) return;
    const next = this.next;
    if (!next) return;
    if (next.step.quiz && !this.revealed.has(next.id) && this.quiz?.nodeId !== next.id) {
      // First press shows the question; the second reveals the answer.
      this.quiz = { nodeId: next.id, tries: 0, hints: 0, message: '', tone: 'info', reveal: false };
      return;
    }
    if (next.step.quiz) this.revealed.add(next.id);
    this.jump(next);
  }
  back() {
    if (this.mode === 'explore') {
      if ((this.explore?.moves.length ?? 0) > 0) this.exploreUndo(1);
      else if (this.node?.parent) this.jump(this.node.parent);
      return;
    }
    if (this.mode === 'play') {
      if (this.node?.parent) this.jump(this.node.parent);
      return;
    }
    if (!this.canNavigate) return;
    if (this.quiz) {
      this.quiz = null;
      return;
    }
    if (this.node?.parent) this.jump(this.node.parent);
  }
  toStart() {
    if (this.mode === 'explore') {
      if (this.root && (this.node !== this.root || (this.explore?.moves.length ?? 0) > 0)) this.jump(this.root);
      return;
    }
    if ((this.canNavigate || this.mode === 'play') && this.root && this.node !== this.root) this.jump(this.root);
  }
  toEnd() {
    if (this.mode === 'play') {
      if (!this.root || !this.isPlaySteppedBack) return;
      const target = mainline(this.root)[this.playFurthest];
      if (target) this.jump(target);
      return;
    }
    if ((!this.canNavigate && this.mode !== 'explore') || !this.root) return;
    let n = this.node ?? this.root;
    for (let c = mainChild(n); c; c = mainChild(c)) n = c;
    this.jump(n);
  }
  private advancePlay(target: Node) {
    if (this.root) {
      const idx = mainline(this.root).indexOf(target);
      if (idx > this.playFurthest) this.playFurthest = idx;
    }
    this.jump(target);
  }
  /** Your-move mode: play the next move that isn't yours to find. */
  continuePlay() {
    if (this.mode !== 'play' || this.awaitingUserMove) return;
    if (this.isPlaySteppedBack) {
      this.toEnd();
      return;
    }
    const next = this.next;
    if (next) this.advancePlay(next);
  }
  /** Your-move mode: start the section over from the beginning. */
  restartPlay() {
    this.playFurthest = 0;
    if (this.root) this.jump(this.root);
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
    this.clearFeedback();
    if (mode === 'explore') {
      const n = this.node;
      if (!n || n.staticPos) return;
      this.explore = { base: n.fen, moves: [], thinking: false };
    } else {
      this.explore = null;
    }
    if (mode === 'play' && this.root) {
      const line = mainline(this.root);
      let n = this.node;
      while (n && line.indexOf(n) < 0) n = n.parent ?? undefined;
      if (n && n !== this.node) this.nodeId = n.id;
      this.playFurthest = Math.max(0, n ? line.indexOf(n) : 0);
    }
    this.mode = mode;
    this.onPositionChanged();
  }

  // ===== moves from the board =====
  onBoardMove(from: string, to: string) {
    const chess = new Chess(this.boardFen);
    let move;
    try {
      move = chess.move({ from, to, promotion: 'q' });
    } catch {
      return;
    }
    if (this.mode === 'explore' && this.explore) {
      this.explore.moves = [...this.explore.moves, { fen: chess.fen(), san: move.san, lastMove: [from, to] }];
      this.onPositionChanged();
      if (this.prefs.autoReply && !chess.isGameOver()) void this.engineReply();
      return;
    }
    if (this.mode === 'play') this.checkAnswer(move.san, chess.fen(), [from, to]);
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
      this.advancePlay(next);
      this.quiz = { ...prev, nodeId: next.id, message: prev.tries === 0 ? 'Correct — that’s the book move!' : 'Got it!', tone: 'good' };
      this.moveBadge = { square: lastMove[1], kind: 'right' };
      const solvedId = next.id;
      const hasNote = !!(next.step.text || next.step.rule || (next.step.note && this.prefs.showNotes));
      this.feedbackTimer = setTimeout(() => {
        this.moveBadge = null;
        this.feedbackTimer = undefined;
        if (hasNote || this.mode !== 'play' || this.node?.id !== solvedId) return;
        const reply = this.next;
        if (reply?.san && this.node.fen.split(' ')[1] !== this.userColor) {
          this.advancePlay(reply);
        }
      }, 750);
      return;
    }
    const side = n.children.find((c) => c.san && strip(c.san) === strip(san));
    const feedback = q?.feedback?.[san] ?? q?.feedback?.[strip(san)] ?? (side ? side.step.text ?? `The book looks at ${side.label} as a side line.` : null);
    const hints = q?.hints ?? [];
    const tries = prev.tries + 1;
    const hintIdx = Math.min(tries, hints.length);
    const message = feedback ?? (hintIdx > 0 && hints[hintIdx - 1] ? `Not quite. Hint: ${hints[hintIdx - 1]}` : 'Not quite — try another move.');
    this.quiz = { nodeId: next.id, tries, hints: hintIdx, message, tone: 'bad', reveal: tries >= 2 };
    this.clearFeedback();
    this.wrongFlash = { fen: fenAfter, lastMove };
    this.moveBadge = { square: lastMove[1], kind: 'wrong' };
    this.feedbackTimer = setTimeout(() => {
      this.wrongFlash = null;
      this.moveBadge = null;
      this.feedbackTimer = undefined;
    }, 750);
  }

  showAnswer() {
    const next = this.next;
    if (!next) return;
    this.revealed.add(next.id);
    this.advancePlay(next);
    this.quiz = { nodeId: next.id, tries: 0, hints: 0, message: `The book move was ${next.label}.`, tone: 'info', reveal: false };
  }
  showHint() {
    const next = this.next;
    if (!next) return;
    const hints = next.step.quiz?.hints ?? [];
    const cur = this.quiz?.nodeId === next.id ? this.quiz : { nodeId: next.id, tries: 0, hints: 0, message: '', tone: 'info' as const, reveal: false };
    const h = Math.min(cur.hints + 1, hints.length);
    this.quiz = { ...cur, hints: h, message: hints[h - 1] ? `Hint: ${hints[h - 1]}` : 'No more hints — try “Show me”.', tone: 'info', reveal: h >= hints.length };
  }

  // ===== engine =====
  private evalToken = 0;
  onPositionChanged() {
    this.recordProgress();
    const node = this.node;
    const wanted = this.prefs.showEval || this.mode === 'explore';
    if (!wanted || !node || (node.staticPos && this.mode !== 'explore')) {
      this.evaluation = null;
      engine.stop();
      return;
    }
    const token = ++this.evalToken;
    this.evaluation = null;
    void engine.analyse(this.boardFen, this.prefs.engineDepth, (e) => {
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
      /* engine move did not apply */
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
  async exploreEngineMove() {
    await this.engineReply();
  }

  // ===== progress =====
  private touch(sectionId: string, p: SectionProgress) {
    const k = this.key(sectionId);
    this.progress = { ...this.progress, [k]: { ...p, updated: Date.now() } };
    this.dirtySections.add(k);
    this.queueSync();
  }

  private markSolved(node: Node) {
    const sid = this.sectionId;
    if (!sid) return;
    const p = this.progress[this.key(sid)] ?? { done: false, solved: [], furthest: 0, total: 0, updated: 0 };
    if (!p.solved.includes(node.label)) this.touch(sid, { ...p, solved: [...p.solved, node.label] });
  }

  private recordProgress() {
    const sid = this.sectionId, root = this.root, node = this.node;
    if (!sid || !root || !node) return;
    const line = mainline(root);
    const idx = line.indexOf(node);
    const p = this.progress[this.key(sid)] ?? { done: false, solved: [], furthest: 0, total: line.length, updated: 0 };
    const furthest = Math.max(p.furthest, idx);
    const done = p.done || this.section?.kind === 'review' || (idx >= 0 && idx === line.length - 1);
    const at = idx >= 0 ? idx : p.at;
    if (furthest === p.furthest && done === p.done && p.total === line.length && at === p.at) return;
    this.touch(sid, { ...p, furthest, done, total: line.length, at });
  }

  sectionPercent(sectionId: string, bookId = this.bookId): number {
    const p = this.progress[this.key(sectionId, bookId)];
    if (!p) return 0;
    if (p.done) return 100;
    return p.total > 1 ? Math.round((p.furthest / (p.total - 1)) * 100) : 0;
  }
  lessonPercent(lesson: Lesson, bookId = this.bookId): number {
    const ids = lesson.sections.map((s) => s.id);
    return Math.round(ids.reduce((a, id) => a + this.sectionPercent(id, bookId), 0) / ids.length);
  }
  bookPercent(bookId: string): number {
    const ls = this.lessonsByBook[bookId] ?? [];
    if (!ls.length) return 0;
    return Math.round(ls.reduce((a, l) => a + this.lessonPercent(l, bookId), 0) / ls.length);
  }
  /** The most recently studied, unfinished section of a book. */
  resumePoint(bookId: string): { lesson: Lesson; section: Section } | null {
    let best: { lesson: Lesson; section: Section; t: number } | null = null;
    for (const lesson of this.lessonsByBook[bookId] ?? [])
      for (const section of lesson.sections) {
        const p = this.progress[this.key(section.id, bookId)];
        if (p && !p.done && (!best || p.updated > best.t)) best = { lesson, section, t: p.updated };
      }
    return best;
  }
  async resetProgress() {
    this.progress = {};
    this.dirtySections.clear();
    if (!usesLocalContent) await api.resetProgress().catch(() => (this.syncState = 'offline'));
  }

  // ===== settings =====
  private applyPrefsTheme() {
    const t = this.theme;
    applyTheme(t);
    try {
      localStorage.setItem(LS_THEME, JSON.stringify(t));
    } catch {
      /* storage full or disabled: the theme still applies for this visit */
    }
  }
  private prefsChanged() {
    this.applyPrefsTheme();
    this.dirtyPrefs = true;
    this.queueSync();
  }
  setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
    this.prefs = { ...this.prefs, [key]: value };
    this.prefsChanged();
    if (key === 'showEval' || key === 'engineDepth') this.onPositionChanged();
  }
  useTheme(id: string) {
    this.setPref('themeId', id);
  }
  upsertTheme(t: Theme) {
    const list = [...this.prefs.customThemes];
    const i = list.findIndex((x) => x.id === t.id);
    if (i >= 0) list[i] = t;
    else list.push(t);
    this.prefs = { ...this.prefs, customThemes: list };
    this.prefsChanged();
  }
  deleteTheme(id: string) {
    this.prefs = {
      ...this.prefs,
      customThemes: this.prefs.customThemes.filter((t) => t.id !== id),
      themeId: this.prefs.themeId === id ? PRESETS[0].id : this.prefs.themeId,
    };
    this.prefsChanged();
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

  // ===== sync =====
  private queueSync(delay = 1200) {
    if (usesLocalContent) return;
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => void this.flush(), delay);
  }

  /** Sends only what changed: preferences if edited, and the touched sections. */
  async flush(keepalive = false) {
    if (usesLocalContent || this.locked) return;
    if (!this.dirtyPrefs && !this.dirtySections.size) return;
    clearTimeout(this.syncTimer);
    const prefs = this.dirtyPrefs ? $state.snapshot(this.prefs) : null;
    const sections = [...this.dirtySections];
    const progress = sections.length ? Object.fromEntries(sections.map((k) => [k, $state.snapshot(this.progress[k])])) : null;
    this.dirtyPrefs = false;
    this.dirtySections.clear();
    this.syncState = 'saving';
    try {
      await api.saveState(prefs, progress, keepalive);
      this.syncState = 'saved';
      this.retryDelay = 2000;
    } catch (e) {
      if (e instanceof api.LockedError) {
        this.relock();
        return;
      }
      // Keep the changes in memory and try again shortly.
      if (prefs) this.dirtyPrefs = true;
      sections.forEach((k) => this.dirtySections.add(k));
      this.syncState = 'offline';
      this.queueSync(this.retryDelay);
      this.retryDelay = Math.min(this.retryDelay * 2, 60000);
    }
  }
}

export const app = new AppState();
