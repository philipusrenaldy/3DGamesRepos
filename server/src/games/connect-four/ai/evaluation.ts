import { CONNECT_FOUR_COLS, CONNECT_FOUR_ROWS } from '@3dgames/shared';
import { ConnectFourBoard, FastSide, opponentFastSide } from '../ConnectFourBoard';

/**
 * 69 jendela 4-sel (horizontal 24 + vertikal 21 + diagonal / 12 + diagonal \ 12)
 * diprakomputasi sekali ke Int8Array datar untuk evaluasi super cepat tanpa alokasi.
 */
const WINDOWS_FLAT: Int8Array = (() => {
  const list: number[] = [];

  // Horizontal (6 rows x 4 starts = 24)
  for (let r = 0; r < CONNECT_FOUR_ROWS; r++) {
    for (let c = 0; c <= CONNECT_FOUR_COLS - 4; c++) {
      list.push(r * 7 + c, r * 7 + c + 1, r * 7 + c + 2, r * 7 + c + 3);
    }
  }

  // Vertikal (7 cols x 3 starts = 21)
  for (let c = 0; c < CONNECT_FOUR_COLS; c++) {
    for (let r = 0; r <= CONNECT_FOUR_ROWS - 4; r++) {
      list.push(r * 7 + c, (r + 1) * 7 + c, (r + 2) * 7 + c, (r + 3) * 7 + c);
    }
  }

  // Diagonal naik-kanan / (3 rows x 4 cols = 12)
  for (let r = 0; r <= CONNECT_FOUR_ROWS - 4; r++) {
    for (let c = 0; c <= CONNECT_FOUR_COLS - 4; c++) {
      list.push(
        r * 7 + c,
        (r + 1) * 7 + (c + 1),
        (r + 2) * 7 + (c + 2),
        (r + 3) * 7 + (c + 3)
      );
    }
  }

  // Diagonal naik-kiri \ (3 rows x 4 cols = 12)
  for (let r = 0; r <= CONNECT_FOUR_ROWS - 4; r++) {
    for (let c = 3; c < CONNECT_FOUR_COLS; c++) {
      list.push(
        r * 7 + c,
        (r + 1) * 7 + (c - 1),
        (r + 2) * 7 + (c - 2),
        (r + 3) * 7 + (c - 3)
      );
    }
  }

  return new Int8Array(list);
})();

const WINDOW_COUNT = WINDOWS_FLAT.length / 4; // 69

/** Bobot posisi per sel (kontrol kolom tengah & baris strategis tengah papan) */
const POSITIONAL_WEIGHTS = new Int8Array([
  // row 0 (bawah)
  3, 4, 5, 7, 5, 4, 3,
  // row 1
  4, 6, 8, 10, 8, 6, 4,
  // row 2
  5, 8, 11, 13, 11, 8, 5,
  // row 3
  5, 8, 11, 13, 11, 8, 5,
  // row 4
  4, 6, 8, 10, 8, 6, 4,
  // row 5 (atas)
  3, 4, 5, 7, 5, 4, 3,
]);

/**
 * Evaluasi heuristik papan dari sudut pandang `side` (positif = menguntungkan `side`).
 * Memperhitungkan:
 * - Kontrol kolom tengah (bobot tinggi di kolom 3, menurun ke kolom 0/6)
 * - Ancaman 3-berderet terbuka (dengan bonus ekstra bila slot kosong siap dimainkan)
 * - Potensi 2-berderet terbuka
 * - Penalti ketat untuk ancaman 3-berderet lawan
 */
export function evaluateBoard(board: ConnectFourBoard, side: FastSide): number {
  const opp = opponentFastSide(side);
  const cells = board.cells;
  const heights = board.heights;
  let score = 0;

  // 1. Bobot posisional (kontrol kolom tengah)
  for (let i = 0; i < 42; i++) {
    const v = cells[i];
    if (v === side) {
      score += POSITIONAL_WEIGHTS[i];
    } else if (v === opp) {
      score -= POSITIONAL_WEIGHTS[i];
    }
  }

  // 2. Evaluasi seluruh 69 jendela 4-sel
  for (let w = 0; w < WINDOW_COUNT; w++) {
    const base = w * 4;
    const i0 = WINDOWS_FLAT[base];
    const i1 = WINDOWS_FLAT[base + 1];
    const i2 = WINDOWS_FLAT[base + 2];
    const i3 = WINDOWS_FLAT[base + 3];

    let myCount = 0;
    let oppCount = 0;
    let emptyIdx = -1;

    const v0 = cells[i0];
    if (v0 === side) myCount++;
    else if (v0 === opp) oppCount++;
    else emptyIdx = i0;

    const v1 = cells[i1];
    if (v1 === side) myCount++;
    else if (v1 === opp) oppCount++;
    else emptyIdx = i1;

    const v2 = cells[i2];
    if (v2 === side) myCount++;
    else if (v2 === opp) oppCount++;
    else emptyIdx = i2;

    const v3 = cells[i3];
    if (v3 === side) myCount++;
    else if (v3 === opp) oppCount++;
    else emptyIdx = i3;

    // Jendela campuran tidak bisa dimenangkan siapa pun
    if (myCount > 0 && oppCount > 0) continue;

    if (myCount === 4) {
      return 100_000;
    } else if (oppCount === 4) {
      return -100_000;
    } else if (myCount === 3) {
      score += 48;
      if (emptyIdx >= 0) {
        const er = (emptyIdx / 7) | 0;
        const ec = emptyIdx - er * 7;
        if (heights[ec] === er) {
          score += 26; // Ancaman langsung siap dijatuhkan
        } else if (heights[ec] === er - 1) {
          score += 10; // Ancaman 1 tingkat di atas permukaan
        }
      }
    } else if (myCount === 2) {
      score += 9;
    } else if (oppCount === 3) {
      score -= 56;
      if (emptyIdx >= 0) {
        const er = (emptyIdx / 7) | 0;
        const ec = emptyIdx - er * 7;
        if (heights[ec] === er) {
          score -= 34; // Ancaman langsung lawan
        } else if (heights[ec] === er - 1) {
          score -= 12;
        }
      }
    } else if (oppCount === 2) {
      score -= 10;
    }
  }

  return score;
}
