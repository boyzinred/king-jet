// Turns authored sections into a tree of positions the board can walk through.
import { Chess } from 'chess.js';
import type { Lesson, Section, Step, Shape } from './types.ts';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface Node {
  id: string;
  parent: Node | null;
  /** Main continuation first, then side lines. */
  children: Node[];
  fen: string;
  san?: string;
  /** "13...Bd6" style label, empty for text-only steps. */
  label: string;
  lastMove?: [string, string];
  step: Step;
  /** 0 on the main line, 1+ inside side lines. */
  depth: number;
  /** Title of the side line this node starts, if any. */
  lineTitle?: string;
  /** Whether this side line was authored "before" (alternative to main move) or "after" (continuation). */
  lineFrom?: 'before' | 'after';
  check: boolean;
  /** Static diagram positions cannot be played from. */
  staticPos: boolean;
}

export class StudyError extends Error {}

function moveLabel(fen: string, san: string): string {
  const [, turn, , , , full] = fen.split(' ');
  return turn === 'w' ? `${full}.${san}` : `${full}...${san}`;
}

/** Light validation for partial diagrams that chess.js would reject (no kings, etc). */
function normaliseFen(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  while (parts.length < 6) parts.push(['w', '-', '-', '0', '1'][parts.length - 1]);
  return parts.join(' ');
}

let counter = 0;
const nextId = () => `n${++counter}`;

/** Compiles every section of a lesson, chaining sections marked `continues`. */
export function compileLesson(lesson: Lesson): Map<string, Node> {
  const out = new Map<string, Node>();
  let lastEnd: Node | undefined;
  for (const section of lesson.sections) {
    if (section.kind === 'review') continue;
    let startFen = section.fen;
    if (section.continues) {
      if (!lastEnd) throw new StudyError(`${section.id}: "continues" but no previous section`);
      startFen = lastEnd.fen;
    }
    const root = compileSection(section, startFen);
    if (section.continues && lastEnd?.lastMove) root.lastMove = lastEnd.lastMove;
    out.set(section.id, root);
    const line = mainline(root);
    // Continue from the last position reached by a move, not a static diagram.
    lastEnd = [...line].reverse().find((n) => !n.staticPos) ?? line.at(-1);
  }
  return out;
}

export function compileSection(section: Section, fen?: string): Node {
  counter = 0;
  const startFen = normaliseFen(fen ?? section.fen ?? START_FEN);
  const steps = section.steps ?? (section.pgn ? parseMovetext(section.pgn) : []);
  const root: Node = {
    id: 'root',
    parent: null,
    children: [],
    fen: startFen,
    label: '',
    step: {},
    depth: 0,
    check: false,
    staticPos: !isLegalFen(startFen),
  };
  // A leading text-only step describes the starting position itself.
  let rest = steps;
  if (steps.length && !steps[0].san && !steps[0].fen && !steps[0].lines) {
    root.step = steps[0];
    rest = steps.slice(1);
  }
  compileSteps(rest, root, 0, section.id, true);
  return root;
}

function isLegalFen(fen: string): boolean {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

function play(fen: string, san: string, where: string) {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    throw new StudyError(`${where}: cannot play ${san} from a static diagram (${fen})`);
  }
  try {
    const mv = chess.move(san);
    return { fen: chess.fen(), from: mv.from, to: mv.to, san: mv.san, check: chess.inCheck() };
  } catch {
    throw new StudyError(`${where}: illegal move ${san} in ${fen}`);
  }
}

function compileSteps(steps: Step[], from: Node, depth: number, where: string, main: boolean, title?: string, lineFrom?: 'before' | 'after') {
  let current = from;
  let first = true;
  steps.forEach((step, i) => {
    const at = `${where} step ${i + 1}${step.san ? ` (${step.san})` : ''}`;
    for (const line of step.lines ?? []) {
      if (line.from === 'before') compileSteps(line.steps, current, depth + 1, `${at} › ${line.title}`, false, line.title, 'before');
    }
    let node: Node;
    if (step.fen) {
      const fen = normaliseFen(step.fen);
      node = base(current, fen, step, depth, !isLegalFen(fen));
    } else if (step.san) {
      const r = play(current.fen, step.san, at);
      node = base(current, r.fen, step, depth, false);
      node.san = r.san;
      node.label = moveLabel(current.fen, r.san);
      node.lastMove = [r.from, r.to];
      node.check = r.check;
    } else {
      node = base(current, current.fen, step, depth, current.staticPos);
      node.lastMove = current.lastMove;
    }
    if (first && !main) {
      node.lineTitle = title;
      node.lineFrom = lineFrom;
    }
    first = false;
    current.children.push(node);
    current = node;
    for (const line of step.lines ?? []) {
      if (line.from === 'after') compileSteps(line.steps, current, depth + 1, `${at} › ${line.title}`, false, line.title, 'after');
    }
  });
}

function base(parent: Node, fen: string, step: Step, depth: number, staticPos: boolean): Node {
  return { id: nextId(), parent, children: [], fen, label: '', step, depth, check: false, staticPos };
}

/** The continuation that is not the start of a side line. */
export function mainChild(node: Node): Node | undefined {
  return node.children.find((c) => !c.lineTitle);
}

export function sideLines(node: Node): Node[] {
  const main = mainChild(node);
  return node.children.filter((c) => c !== main);
}

export function pathTo(node: Node): Node[] {
  const path: Node[] = [];
  for (let n: Node | null = node; n; n = n.parent) path.unshift(n);
  return path;
}

export function mainline(root: Node): Node[] {
  const out = [root];
  for (let n = mainChild(root); n; n = mainChild(n)) out.push(n);
  return out;
}

export function walk(root: Node, fn: (n: Node) => void) {
  fn(root);
  root.children.forEach((c) => walk(c, fn));
}

export function findNode(root: Node, id: string): Node | undefined {
  let hit: Node | undefined;
  walk(root, (n) => {
    if (n.id === id) hit = n;
  });
  return hit;
}

// ---------- movetext for supplementary games ----------

const SHAPE_RE = /\[%s ([^\]]+)\]/g;

/** Parses "1.e4 c5 {comment} 2.Nf3 {[%s d5:peach] comment #d}" into steps. Variations stay as comment text. */
export function parseMovetext(text: string): Step[] {
  const steps: Step[] = [];
  const intro: string[] = [];
  const re = /\{([^}]*)\}|(\d+\.(?:\.\.)?)|(1-0|0-1|1\/2-1\/2|\*)|([^\s{}]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[1] !== undefined) {
      let body = m[1];
      const shapes: Shape[] = [];
      body = body.replace(SHAPE_RE, (_, s: string) => {
        shapes.push(...s.trim().split(/\s+/));
        return '';
      });
      const diagram = /#d\b/.test(body);
      body = body.replace(/#d\b/, '').trim();
      const target = steps[steps.length - 1];
      if (!target) {
        if (body) intro.push(body);
        continue;
      }
      if (body) target.text = target.text ? `${target.text} ${body}` : body;
      if (shapes.length) target.shapes = [...(target.shapes ?? []), ...shapes];
      if (diagram) target.diagram = true;
    } else if (m[3]) {
      const last = steps[steps.length - 1];
      if (last) last.text = `${last.text ? last.text + ' ' : ''}**${m[3]}**`;
    } else if (m[4]) {
      steps.push({ san: m[4].replace(/[!?]+$/, '') });
    }
  }
  if (intro.length) steps.unshift({ text: intro.join(' ') });
  return steps;
}

export function parseShape(s: Shape): { orig: string; dest?: string; brush: string } {
  const [squares, brush = 'peach'] = s.split(':');
  const [orig, dest] = squares.split('-');
  return { orig, dest, brush };
}
