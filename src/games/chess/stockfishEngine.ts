import type { PieceSymbol, Square } from 'chess.js';
import type { Difficulty } from '../../types/game';
import { chooseChessAiMove } from './ai';

export interface StockfishMove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  uci: string;
}

export interface StockfishEval {
  /** Evaluation in centipawns from White's perspective (+ = Hollanders/White better) */
  cp: number;
  /** Mate in N moves from White's perspective (negative = Black mates) */
  mate: number | null;
  depth: number;
  bestUci: string | null;
  pv: string[];
}

export interface StockfishPreset {
  label: string;
  eloHint: string;
  skillLevel: number;
  depth: number;
  moveTimeMs: number;
}

export const STOCKFISH_PRESETS: Record<Difficulty, StockfishPreset> = {
  easy: { label: 'Makkelijk', eloHint: '~1000 Elo', skillLevel: 2, depth: 5, moveTimeMs: 320 },
  medium: { label: 'Normaal', eloHint: '~1750 Elo', skillLevel: 10, depth: 10, moveTimeMs: 650 },
  hard: { label: 'Meester', eloHint: 'Stockfish Max', skillLevel: 20, depth: 14, moveTimeMs: 1200 },
};

function parseUciMove(uci: string): StockfishMove | null {
  if (!uci || uci.length < 4 || uci === '(none)') return null;
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const promoChar = uci.length >= 5 ? uci[4].toLowerCase() : undefined;
  const validPromos = ['q', 'r', 'b', 'n'];
  const promotion = promoChar && validPromos.includes(promoChar) ? (promoChar as PieceSymbol) : undefined;
  return { from, to, promotion, uci };
}

class StockfishClient {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private initPromise: Promise<boolean> | null = null;
  private activeResolve: ((uci: string | null) => void) | null = null;
  private activeTimer: number | null = null;
  private onEvalCallback: ((ev: StockfishEval) => void) | null = null;
  private currentTurn: 'w' | 'b' = 'w';
  private lastEval: StockfishEval = { cp: 0, mate: null, depth: 0, bestUci: null, pv: [] };

  public isReady(): boolean {
    return this.ready;
  }

  public isFailed(): boolean {
    return this.failed;
  }

  public init(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.failed) return Promise.resolve(false);
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<boolean>((resolve) => {
      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = w;

        const bootTimeout = window.setTimeout(() => {
          if (!this.ready) {
            this.failed = true;
            try {
              w.terminate();
            } catch {
              // ignore
            }
            this.worker = null;
            resolve(false);
          }
        }, 12000);

        w.onmessage = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
          if (line.startsWith('uciok')) {
            w.postMessage('isready');
            return;
          }
          if (line.startsWith('readyok')) {
            if (!this.ready) {
              this.ready = true;
              window.clearTimeout(bootTimeout);
              resolve(true);
            }
            return;
          }
          if (line.startsWith('info ')) {
            this.handleInfoLine(line);
            return;
          }
          if (line.startsWith('bestmove ')) {
            const parts = line.split(/\s+/);
            const best = parts[1] ?? null;
            if (this.activeTimer) {
              window.clearTimeout(this.activeTimer);
              this.activeTimer = null;
            }
            const cb = this.activeResolve;
            this.activeResolve = null;
            if (cb) cb(best);
          }
        };

        w.onerror = () => {
          window.clearTimeout(bootTimeout);
          this.failed = true;
          this.ready = false;
          this.worker = null;
          resolve(false);
        };

        w.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.initPromise;
  }

  private handleInfoLine(line: string) {
    const depthMatch = line.match(/\bdepth (\d+)/);
    const cpMatch = line.match(/\bscore cp (-?\d+)/);
    const mateMatch = line.match(/\bscore mate (-?\d+)/);
    const pvMatch = line.match(/\bpv (.+)$/);
    if (!depthMatch && !cpMatch && !mateMatch) return;

    const flip = this.currentTurn === 'b' ? -1 : 1;
    let cp = this.lastEval.cp;
    let mate: number | null = this.lastEval.mate;

    if (mateMatch) {
      mate = parseInt(mateMatch[1], 10) * flip;
      cp = mate > 0 ? 10000 - mate * 10 : -10000 - mate * 10;
    } else if (cpMatch) {
      cp = parseInt(cpMatch[1], 10) * flip;
      mate = null;
    }

    const pv = pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 6) : this.lastEval.pv;
    this.lastEval = {
      cp,
      mate,
      depth: depthMatch ? parseInt(depthMatch[1], 10) : this.lastEval.depth,
      bestUci: pv[0] ?? this.lastEval.bestUci,
      pv,
    };
    this.onEvalCallback?.(this.lastEval);
  }

  public stop() {
    if (this.worker && this.ready) {
      this.worker.postMessage('stop');
    }
    if (this.activeTimer) {
      window.clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeResolve) {
      const cb = this.activeResolve;
      this.activeResolve = null;
      cb(null);
    }
  }

  public async findBestMove(
    fen: string,
    difficulty: Difficulty,
    onEval?: (ev: StockfishEval) => void,
    overrideSkill?: number,
  ): Promise<{ move: StockfishMove | null; evalInfo: StockfishEval; engineUsed: 'stockfish' | 'fallback' }> {
    const ok = await this.init();
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';

    if (!ok || !this.worker) {
      const fb = chooseChessAiMove(fen, difficulty);
      return {
        move: fb ? { from: fb.from, to: fb.to, promotion: fb.promotion, uci: `${fb.from}${fb.to}${fb.promotion ?? ''}` } : null,
        evalInfo: this.lastEval,
        engineUsed: 'fallback',
      };
    }

    this.stop();
    const preset = STOCKFISH_PRESETS[difficulty];
    const skill = Math.min(20, Math.max(0, overrideSkill ?? preset.skillLevel));
    this.lastEval = { cp: this.lastEval.cp, mate: this.lastEval.mate, depth: 0, bestUci: null, pv: [] };
    this.onEvalCallback = onEval ?? null;

    const uci = await new Promise<string | null>((resolve) => {
      this.activeResolve = resolve;
      this.activeTimer = window.setTimeout(() => {
        this.stop();
      }, preset.moveTimeMs + 2500);

      this.worker!.postMessage(`setoption name Skill Level value ${skill}`);
      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go depth ${preset.depth} movetime ${preset.moveTimeMs}`);
    });

    const parsed = uci ? parseUciMove(uci) : null;
    if (!parsed) {
      const fb = chooseChessAiMove(fen, difficulty);
      return {
        move: fb ? { from: fb.from, to: fb.to, promotion: fb.promotion, uci: `${fb.from}${fb.to}${fb.promotion ?? ''}` } : null,
        evalInfo: this.lastEval,
        engineUsed: 'fallback',
      };
    }

    this.lastEval = { ...this.lastEval, bestUci: parsed.uci };
    return { move: parsed, evalInfo: this.lastEval, engineUsed: 'stockfish' };
  }

  public async evaluatePosition(
    fen: string,
    moveTimeMs = 450,
    onEval?: (ev: StockfishEval) => void,
  ): Promise<StockfishEval | null> {
    const ok = await this.init();
    if (!ok || !this.worker) return null;
    this.stop();
    this.currentTurn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    this.lastEval = { cp: 0, mate: null, depth: 0, bestUci: null, pv: [] };
    this.onEvalCallback = onEval ?? null;

    const uci = await new Promise<string | null>((resolve) => {
      this.activeResolve = resolve;
      this.activeTimer = window.setTimeout(() => this.stop(), moveTimeMs + 1500);
      this.worker!.postMessage('setoption name Skill Level value 20');
      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go movetime ${moveTimeMs}`);
    });

    const parsed = uci ? parseUciMove(uci) : null;
    return {
      ...this.lastEval,
      bestUci: parsed?.uci ?? this.lastEval.bestUci,
    };
  }
}

export const stockfish = new StockfishClient();

export function formatEvalLabel(ev: StockfishEval): string {
  if (ev.mate !== null) {
    return ev.mate > 0 ? `#${ev.mate}` : `-#${Math.abs(ev.mate)}`;
  }
  const pawns = ev.cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}
