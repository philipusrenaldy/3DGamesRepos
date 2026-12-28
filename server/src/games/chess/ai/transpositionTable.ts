export const TT_EMPTY = 0;
export const TT_EXACT = 1;
export const TT_LOWER = 2;
export const TT_UPPER = 3;

export const MATE_SCORE = 30000;
export const MATE_THRESHOLD = 29000;

export interface TTProbeResult {
  hit: boolean;
  score: number;
  bestMove: number;
  depth: number;
  flag: number;
}

/**
 * Fixed-size typed-array Transposition Table indexed by 64-bit Zobrist hash (lo, hi).
 * 262,144 entries (~6 MB), zero garbage-collection overhead during search.
 */
export class TranspositionTable {
  private readonly mask: number;
  private readonly keyLo: Uint32Array;
  private readonly keyHi: Uint32Array;
  private readonly score: Int32Array;
  private readonly bestMove: Int32Array;
  private readonly depth: Int8Array;
  private readonly flag: Uint8Array;

  constructor(sizePowerOfTwo = 18) {
    const size = 1 << sizePowerOfTwo;
    this.mask = size - 1;
    this.keyLo = new Uint32Array(size);
    this.keyHi = new Uint32Array(size);
    this.score = new Int32Array(size);
    this.bestMove = new Int32Array(size);
    this.depth = new Int8Array(size);
    this.flag = new Uint8Array(size);
  }

  public clear(): void {
    this.flag.fill(TT_EMPTY);
  }

  public probe(lo: number, hi: number, ply: number): TTProbeResult {
    const idx = lo & this.mask;
    const f = this.flag[idx];
    if (f !== TT_EMPTY && this.keyLo[idx] === (lo >>> 0) && this.keyHi[idx] === (hi >>> 0)) {
      let sc = this.score[idx];
      if (sc > MATE_THRESHOLD) sc -= ply;
      else if (sc < -MATE_THRESHOLD) sc += ply;
      return {
        hit: true,
        score: sc,
        bestMove: this.bestMove[idx],
        depth: this.depth[idx],
        flag: f,
      };
    }
    return { hit: false, score: 0, bestMove: 0, depth: -1, flag: TT_EMPTY };
  }

  public store(
    lo: number,
    hi: number,
    depth: number,
    score: number,
    flag: number,
    bestMove: number,
    ply: number
  ): void {
    const idx = lo & this.mask;
    // Depth-preferred replacement (always replace if empty, same key, or deeper/equal)
    const existingFlag = this.flag[idx];
    if (
      existingFlag !== TT_EMPTY &&
      (this.keyLo[idx] !== (lo >>> 0) || this.keyHi[idx] !== (hi >>> 0)) &&
      this.depth[idx] > depth + 1
    ) {
      return;
    }

    let storedScore = score;
    if (storedScore > MATE_THRESHOLD) storedScore += ply;
    else if (storedScore < -MATE_THRESHOLD) storedScore -= ply;

    this.keyLo[idx] = lo >>> 0;
    this.keyHi[idx] = hi >>> 0;
    this.score[idx] = storedScore;
    this.bestMove[idx] = bestMove;
    this.depth[idx] = depth;
    this.flag[idx] = flag;
  }
}
