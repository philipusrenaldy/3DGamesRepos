import {
  countDiscs,
  countLegalMovesFast,
  FAST_EMPTY,
  FastBoard,
  FastSide,
} from '../OthelloBoard';

/**
 * Matriks bobot posisional klasik Othello (8x8):
 * - 4 sudut (0, 7, 56, 63) bernilai sangat tinggi (+120)
 * - X-squares (9, 14, 49, 54) & C-squares (1, 8, 6, 15, 48, 57, 55, 62) diberi penalti berat saat sudut terkait kosong
 */
export const OTHELLO_POSITIONAL_WEIGHTS: readonly number[] = [
  120, -25, 20,  5,  5, 20, -25, 120,
  -25, -45, -5, -5, -5, -5, -45, -25,
   20,  -5, 15,  3,  3, 15,  -5,  20,
    5,  -5,  3,  3,  3,  3,  -5,   5,
    5,  -5,  3,  3,  3,  3,  -5,   5,
   20,  -5, 15,  3,  3, 15,  -5,  20,
  -25, -45, -5, -5, -5, -5, -45, -25,
  120, -25, 20,  5,  5, 20, -25, 120,
];

interface CornerCluster {
  corner: number;
  xSquare: number;
  cSquares: readonly [number, number];
}

export const CORNER_CLUSTERS: readonly CornerCluster[] = [
  { corner: 0, xSquare: 9, cSquares: [1, 8] },
  { corner: 7, xSquare: 14, cSquares: [6, 15] },
  { corner: 56, xSquare: 49, cSquares: [48, 57] },
  { corner: 63, xSquare: 54, cSquares: [55, 62] },
];

const NEIGHBOR_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

/**
 * Evaluasi Positional Weight Matrix dinamis untuk Hard AI:
 * - Memprioritaskan sudut & menghindari X/C-square di sebelah sudut kosong
 * - Begitu sudut dikuasai, X/C-square di sebelahnya tidak lagi dipenalti
 */
export function evaluatePositional(board: FastBoard, side: FastSide): number {
  const opp = -side as FastSide;
  let score = 0;

  for (let i = 0; i < 64; i++) {
    const v = board[i];
    if (v === side) score += OTHELLO_POSITIONAL_WEIGHTS[i];
    else if (v === opp) score -= OTHELLO_POSITIONAL_WEIGHTS[i];
  }

  // Koreksi dinamis untuk X-square & C-square ketika sudut terkait sudah terisi
  for (let k = 0; k < 4; k++) {
    const { corner, xSquare, cSquares } = CORNER_CLUSTERS[k];
    const cornerOwner = board[corner];
    if (cornerOwner !== FAST_EMPTY) {
      // Hapus penalti X-square (-45) & ganti bonus (+20) jika pemiliknya sama dengan sudut
      const xOwner = board[xSquare];
      if (xOwner === side) {
        score += 45 + (cornerOwner === side ? 18 : -5);
      } else if (xOwner === opp) {
        score -= 45 + (cornerOwner === opp ? 18 : -5);
      }

      for (let j = 0; j < 2; j++) {
        const cSq = cSquares[j];
        const cOwner = board[cSq];
        if (cOwner === side) {
          score += 25 + (cornerOwner === side ? 20 : 0);
        } else if (cOwner === opp) {
          score -= 25 + (cornerOwner === opp ? 20 : 0);
        }
      }
    }
  }

  // Sedikit dorongan mobility di Hard AI agar tidak mudah terjebak pass
  const myMoves = countLegalMovesFast(board, side);
  const oppMoves = countLegalMovesFast(board, opp);
  score += (myMoves - oppMoves) * 8;

  return score;
}

/**
 * Menghitung jumlah keping stabil (tidak mungkin lagi dibalik hingga akhir pertandingan)
 * untuk kedua pemain menggunakan propagasi stabilitas dari sudut & tepi.
 */
export function countStableDiscs(board: FastBoard): { blackStable: number; whiteStable: number } {
  const stable = new Int8Array(64); // 1 = stable Black, -1 = stable White, 0 = unstable

  // 1. Cek baris & kolom penuh (tidak punya sel kosong)
  const fullRow = new Uint8Array(8);
  const fullCol = new Uint8Array(8);
  for (let r = 0; r < 8; r++) {
    let rFull = 1;
    let cFull = 1;
    for (let c = 0; c < 8; c++) {
      if (board[(r << 3) | c] === FAST_EMPTY) rFull = 0;
      if (board[(c << 3) | r] === FAST_EMPTY) cFull = 0;
    }
    fullRow[r] = rFull;
    fullCol[r] = cFull;
  }

  // 2. Cek diagonal utama (r - c + 7 -> 0..14) dan anti-diagonal (r + c -> 0..14) penuh
  const fullDiag1 = new Uint8Array(15);
  const fullDiag2 = new Uint8Array(15);
  fullDiag1.fill(1);
  fullDiag2.fill(1);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[(r << 3) | c] === FAST_EMPTY) {
        fullDiag1[r - c + 7] = 0;
        fullDiag2[r + c] = 0;
      }
    }
  }

  // 3. Propagasi iteratif stabilitas (sebuah keping stabil jika di ke-4 sumbu ia aman)
  let changed = true;
  let guard = 0;
  while (changed && guard < 12) {
    changed = false;
    guard++;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const idx = (r << 3) | c;
        const owner = board[idx];
        if (owner === FAST_EMPTY || stable[idx] !== 0) continue;

        // Sumbu Horizontal
        const horizSafe =
          fullRow[r] === 1 ||
          c === 0 ||
          c === 7 ||
          stable[idx - 1] === owner ||
          stable[idx + 1] === owner;
        if (!horizSafe) continue;

        // Sumbu Vertikal
        const vertSafe =
          fullCol[c] === 1 ||
          r === 0 ||
          r === 7 ||
          stable[idx - 8] === owner ||
          stable[idx + 8] === owner;
        if (!vertSafe) continue;

        // Sumbu Diagonal 1 (\)
        const d1Safe =
          fullDiag1[r - c + 7] === 1 ||
          r === 0 ||
          c === 0 ||
          r === 7 ||
          c === 7 ||
          stable[idx - 9] === owner ||
          stable[idx + 9] === owner;
        if (!d1Safe) continue;

        // Sumbu Diagonal 2 (/)
        const d2Safe =
          fullDiag2[r + c] === 1 ||
          r === 0 ||
          c === 7 ||
          r === 7 ||
          c === 0 ||
          stable[idx - 7] === owner ||
          stable[idx + 7] === owner;
        if (!d2Safe) continue;

        stable[idx] = owner;
        changed = true;
      }
    }
  }

  let blackStable = 0;
  let whiteStable = 0;
  for (let i = 0; i < 64; i++) {
    if (stable[i] === 1) blackStable++;
    else if (stable[i] === -1) whiteStable++;
  }
  return { blackStable, whiteStable };
}

/**
 * Evaluasi komprehensif Unbeatable AI:
 * Menggabungkan Corner Control, Dynamic X/C-squares, Mobility, Stability, Frontier Discs,
 * Positional Weight Matrix, Parity, dan Disc Count (berbasis fase permainan).
 */
export function evaluateUnbeatable(board: FastBoard, side: FastSide): number {
  const opp = -side as FastSide;
  const counts = countDiscs(board);
  const myDiscs = side === 1 ? counts.black : counts.white;
  const oppDiscs = side === 1 ? counts.white : counts.black;
  const empty = counts.empty;

  // Kondisi terminal penuh
  if (empty === 0) {
    if (myDiscs > oppDiscs) return 100_000 + (myDiscs - oppDiscs) * 100;
    if (myDiscs < oppDiscs) return -100_000 + (myDiscs - oppDiscs) * 100;
    return 0;
  }

  // 1. Mobility (memaksimalkan pilihan langkah sendiri & mencekik langkah lawan)
  const myMoves = countLegalMovesFast(board, side);
  const oppMoves = countLegalMovesFast(board, opp);

  if (myMoves === 0 && oppMoves === 0) {
    if (myDiscs > oppDiscs) return 100_000 + (myDiscs - oppDiscs) * 100;
    if (myDiscs < oppDiscs) return -100_000 + (myDiscs - oppDiscs) * 100;
    return 0;
  }

  const totalMoves = myMoves + oppMoves;
  const mobilityRatio = totalMoves > 0 ? ((myMoves - oppMoves) / totalMoves) * 100 : 0;
  const mobilityDiff = myMoves - oppMoves;
  // Bonus ekstra jika lawan terpaksa pass!
  const passBonus = oppMoves === 0 ? 180 : myMoves === 0 ? -180 : 0;

  // 2. Corner Control & Dynamic X/C Squares
  let myCorners = 0;
  let oppCorners = 0;
  let cornerDanger = 0;

  for (let k = 0; k < 4; k++) {
    const { corner, xSquare, cSquares } = CORNER_CLUSTERS[k];
    const cOwner = board[corner];
    if (cOwner === side) {
      myCorners++;
    } else if (cOwner === opp) {
      oppCorners++;
    } else {
      // Sudut masih kosong: menaruh di X-square / C-square sangat berbahaya
      const xOwner = board[xSquare];
      if (xOwner === side) cornerDanger -= 160;
      else if (xOwner === opp) cornerDanger += 160;

      for (let j = 0; j < 2; j++) {
        const sqOwner = board[cSquares[j]];
        if (sqOwner === side) cornerDanger -= 72;
        else if (sqOwner === opp) cornerDanger += 72;
      }
    }
  }
  const cornerScore = (myCorners - oppCorners) * 380 + cornerDanger;

  // 3. Stability (keping permanen tidak bisa dibalik lagi)
  const { blackStable, whiteStable } = countStableDiscs(board);
  const myStable = side === 1 ? blackStable : whiteStable;
  const oppStable = side === 1 ? whiteStable : blackStable;
  const stabilityScore = (myStable - oppStable) * 68;

  // 4. Frontier discs (keping bersebelahan kotak kosong -> rawan dibalik lawan) + Positional Matrix
  let myFrontier = 0;
  let oppFrontier = 0;
  let positionalScore = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const idx = (r << 3) | c;
      const cell = board[idx];
      if (cell === FAST_EMPTY) continue;

      if (cell === side) positionalScore += OTHELLO_POSITIONAL_WEIGHTS[idx];
      else positionalScore -= OTHELLO_POSITIONAL_WEIGHTS[idx];

      let touchesEmpty = false;
      for (let d = 0; d < 8; d++) {
        const nr = r + NEIGHBOR_OFFSETS[d][0];
        const nc = c + NEIGHBOR_OFFSETS[d][1];
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[(nr << 3) | nc] === FAST_EMPTY) {
          touchesEmpty = true;
          break;
        }
      }
      if (touchesEmpty) {
        if (cell === side) myFrontier++;
        else oppFrontier++;
      }
    }
  }
  const frontierScore = (oppFrontier - myFrontier) * 20;

  // 5. Phase-dependent weighting (Opening -> Midgame -> Late Midgame)
  // Di early/midgame, terlalu banyak keping justru buruk (evaporation strategy); di akhir, jumlah keping makin penting
  const progress = (64 - empty) / 64; // 0..1
  const mobilityWeight = empty > 20 ? 34 : 24;
  const discDiffWeight = empty > 24 ? -2 : empty > 14 ? 8 : 26;
  const parityBonus = empty <= 18 && empty % 2 === 1 ? 25 : 0;

  return (
    cornerScore +
    stabilityScore +
    mobilityDiff * mobilityWeight +
    mobilityRatio * (2.6 - progress * 0.8) +
    passBonus +
    frontierScore +
    positionalScore * 1.15 +
    (myDiscs - oppDiscs) * discDiffWeight +
    parityBonus
  );
}
