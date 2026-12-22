// Small wrapper around the Stockfish web worker. One search at a time; a new
// request stops the current one. Scores are converted to White's point of view.

export interface Evaluation {
  fen: string;
  depth: number;
  /** Centipawns from White's point of view (null when mate is found). */
  cp: number | null;
  /** Moves to mate from White's point of view (positive = White mates). */
  mate: number | null;
  /** Best line in UCI notation. */
  pv: string[];
}

type Listener = (e: Evaluation) => void;

class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private busy = false;
  private pending: { fen: string; depth: number; listener: Listener; resolve: (e: Evaluation | null) => void } | null = null;
  private current: { fen: string; listener: Listener; resolve: (e: Evaluation | null) => void; last: Evaluation | null } | null = null;
  private cache = new Map<string, Evaluation>();
  failed = false;

  private boot() {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      try {
        this.worker = new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);
      } catch (e) {
        this.failed = true;
        reject(e);
        return;
      }
      this.worker.onerror = () => {
        this.failed = true;
        reject(new Error('engine failed to load'));
      };
      this.worker.onmessage = (ev) => {
        const line = String(ev.data);
        if (line === 'readyok') resolve();
        else this.onLine(line);
      };
      this.worker.postMessage('uci');
      this.worker.postMessage('setoption name Hash value 32');
      this.worker.postMessage('isready');
    });
    return this.ready;
  }

  private onLine(line: string) {
    const cur = this.current;
    if (!cur) return;
    if (line.startsWith('info') && line.includes(' pv ') && !line.includes('multipv 2')) {
      const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? 0);
      const cpM = / score cp (-?\d+)/.exec(line);
      const mateM = / score mate (-?\d+)/.exec(line);
      const pv = line.split(' pv ')[1].trim().split(/\s+/);
      const sign = cur.fen.split(' ')[1] === 'w' ? 1 : -1;
      const ev: Evaluation = {
        fen: cur.fen,
        depth,
        cp: cpM ? sign * Number(cpM[1]) : null,
        mate: mateM ? sign * Number(mateM[1]) : null,
        pv,
      };
      cur.last = ev;
      cur.listener(ev);
    } else if (line.startsWith('bestmove')) {
      const done = cur;
      this.current = null;
      this.busy = false;
      if (done.last) this.cache.set(done.fen, done.last);
      done.resolve(done.last);
      this.next();
    }
  }

  private next() {
    if (this.busy || !this.pending || !this.worker) return;
    const job = this.pending;
    this.pending = null;
    this.busy = true;
    this.current = { fen: job.fen, listener: job.listener, resolve: job.resolve, last: null };
    this.worker.postMessage(`position fen ${job.fen}`);
    this.worker.postMessage(`go depth ${job.depth}`);
  }

  /** Analyse a position. Resolves with the final evaluation, or null if superseded. */
  async analyse(fen: string, depth: number, listener: Listener = () => {}): Promise<Evaluation | null> {
    const hit = this.cache.get(fen);
    if (hit && hit.depth >= depth) {
      listener(hit);
      return hit;
    }
    try {
      await this.boot();
    } catch {
      return null;
    }
    if (this.pending) this.pending.resolve(null);
    return new Promise((resolve) => {
      this.pending = { fen, depth, listener, resolve };
      if (this.busy) this.worker!.postMessage('stop');
      else this.next();
    });
  }

  stop() {
    if (this.pending) {
      this.pending.resolve(null);
      this.pending = null;
    }
    if (this.busy) this.worker?.postMessage('stop');
  }
}

export const engine = new Engine();

/** Maps an evaluation to 0..1 for the eval bar (White's share). */
export function whiteShare(e: Evaluation | null): number {
  if (!e) return 0.5;
  if (e.mate !== null) return e.mate > 0 ? 1 : 0;
  const cp = e.cp ?? 0;
  return 1 / (1 + Math.exp(-cp / 260));
}

export function formatEval(e: Evaluation | null): string {
  if (!e) return '…';
  if (e.mate !== null) return `${e.mate > 0 ? '' : '−'}M${Math.abs(e.mate)}`;
  const v = (e.cp ?? 0) / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}

/** Plain-language reading of an evaluation for beginners. */
export function describeEval(e: Evaluation | null): string {
  if (!e) return 'Thinking…';
  if (e.mate !== null) return `${e.mate > 0 ? 'White' : 'Black'} has a forced checkmate in ${Math.abs(e.mate)}.`;
  const cp = e.cp ?? 0;
  const side = cp > 0 ? 'White' : 'Black';
  const a = Math.abs(cp);
  if (a < 40) return 'The position is about equal.';
  if (a < 110) return `${side} is slightly better.`;
  if (a < 250) return `${side} is clearly better.`;
  return `${side} is winning.`;
}
