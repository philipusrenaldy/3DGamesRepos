/**
 * Deterministic 64-bit Zobrist hashing split into two 32-bit unsigned integers (lo, hi)
 * for zero-allocation Transposition Tables and threefold repetition detection.
 */

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const nextRand = createPrng(0x3d6a9e2b);

/** 12 piece indices (0..5 = White P,N,B,R,Q,K; 6..11 = Black P,N,B,R,Q,K) x 64 squares */
export const ZOBRIST_PIECE_LO = new Uint32Array(12 * 64);
export const ZOBRIST_PIECE_HI = new Uint32Array(12 * 64);

for (let i = 0; i < 12 * 64; i++) {
  ZOBRIST_PIECE_LO[i] = nextRand();
  ZOBRIST_PIECE_HI[i] = nextRand();
}

/** 16 possible 4-bit castling rights masks */
export const ZOBRIST_CASTLING_LO = new Uint32Array(16);
export const ZOBRIST_CASTLING_HI = new Uint32Array(16);

for (let i = 0; i < 16; i++) {
  ZOBRIST_CASTLING_LO[i] = nextRand();
  ZOBRIST_CASTLING_HI[i] = nextRand();
}

/** 8 en passant files (a..h) */
export const ZOBRIST_EP_LO = new Uint32Array(8);
export const ZOBRIST_EP_HI = new Uint32Array(8);

for (let i = 0; i < 8; i++) {
  ZOBRIST_EP_LO[i] = nextRand();
  ZOBRIST_EP_HI[i] = nextRand();
}

/** Side to move (XORed when Black to move) */
export const ZOBRIST_SIDE_LO = nextRand();
export const ZOBRIST_SIDE_HI = nextRand();
