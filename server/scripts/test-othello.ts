import assert from 'assert';
import {
  CpuDifficulty,
  getRoomForGame,
  OTHELLO_DIRECTIONS,
  OTHELLO_GAME_ID,
  OthelloCell,
  othelloCoordsToIndex,
  ResortAnnouncementInput,
  SeatInfo,
} from '@3dgames/shared';
import { GameRegistry } from '../src/core/GameRegistry';
import {
  getOthelloBotStrategy,
  OthelloEngine,
  othelloGameDefinition,
  UnbeatableOthelloStrategy,
} from '../src/games/othello';
import { cellsToFastBoard, FAST_BLACK } from '../src/games/othello/OthelloBoard';

function makeHumanSeats(): SeatInfo[] {
  return [
    {
      seatIndex: 0,
      playerId: 'p-black',
      nickname: 'Pemain Hitam',
      isBot: false,
      botTakeover: false,
      connected: true,
    },
    {
      seatIndex: 1,
      playerId: 'p-white',
      nickname: 'Pemain Putih',
      isBot: false,
      botTakeover: false,
      connected: true,
    },
  ];
}

function makeBotSeats(blackDiff: CpuDifficulty, whiteDiff: CpuDifficulty): SeatInfo[] {
  return [
    {
      seatIndex: 0,
      playerId: `bot-black-${blackDiff}`,
      nickname: `CPU Hitam (${blackDiff})`,
      isBot: true,
      botDifficulty: blackDiff,
      botTakeover: false,
      connected: true,
    },
    {
      seatIndex: 1,
      playerId: `bot-white-${whiteDiff}`,
      nickname: `CPU Putih (${whiteDiff})`,
      isBot: true,
      botDifficulty: whiteDiff,
      botTakeover: false,
      connected: true,
    },
  ];
}

function emptyCells(): OthelloCell[] {
  return new Array<OthelloCell>(64).fill(null);
}

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function testRegistryAndRoom(): void {
  const registry = new GameRegistry();
  registry.registerGame(othelloGameDefinition);
  const def = registry.getGame(OTHELLO_GAME_ID);
  assert.ok(def, 'Othello harus terdaftar di GameRegistry');
  assert.strictEqual(def?.meta.seatsPerTable, 2);
  assert.strictEqual(getRoomForGame(OTHELLO_GAME_ID), 'board_games_room');
  console.log('✓ 1. Registrasi GameRegistry & Board Games Room lolos');
}

function testInitialPositionAndValidation(): void {
  const engine = new OthelloEngine(
    'test-init',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true }
  );
  engine.syncSeats(makeHumanSeats());
  engine.startGame();

  const st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.phase, 'playing');
  assert.strictEqual(st.currentTurnSeat, 0);
  assert.strictEqual(st.currentTurnDisc, 'B');
  assert.strictEqual(st.blackCount, 2);
  assert.strictEqual(st.whiteCount, 2);
  assert.strictEqual(st.emptyCount, 60);

  // Posisi 4 keping awal bersilang standar
  assert.strictEqual(st.board[othelloCoordsToIndex(3, 3)], 'W');
  assert.strictEqual(st.board[othelloCoordsToIndex(3, 4)], 'B');
  assert.strictEqual(st.board[othelloCoordsToIndex(4, 3)], 'B');
  assert.strictEqual(st.board[othelloCoordsToIndex(4, 4)], 'W');

  // 4 langkah legal awal untuk Hitam: (2,3), (3,2), (4,5), (5,4)
  const expectedLegal = [
    othelloCoordsToIndex(2, 3),
    othelloCoordsToIndex(3, 2),
    othelloCoordsToIndex(4, 5),
    othelloCoordsToIndex(5, 4),
  ].sort((a, b) => a - b);
  const actualLegal = st.legalMoves.map((m) => m.index).sort((a, b) => a - b);
  assert.deepStrictEqual(actualLegal, expectedLegal, 'Langkah legal awal Hitam harus tepat 4 kotak');

  // Tolak langkah giliran salah & kotak ilegal
  assert.strictEqual(
    engine.handleAction(1, { type: 'place_disc', index: othelloCoordsToIndex(2, 3) }).ok,
    false
  );
  assert.strictEqual(
    engine.handleAction(0, { type: 'place_disc', index: othelloCoordsToIndex(0, 0) }).ok,
    false
  );
  assert.strictEqual(
    engine.handleAction(0, { type: 'place_disc', index: othelloCoordsToIndex(3, 3) }).ok,
    false
  );

  // Langkah legal (2,3) membalik (3,3) menjadi Hitam
  const res = engine.handleAction(0, { type: 'place_disc', index: othelloCoordsToIndex(2, 3) });
  assert.strictEqual(res.ok, true);
  const after = engine.getClientStateForViewer(0);
  assert.strictEqual(after.board[othelloCoordsToIndex(2, 3)], 'B');
  assert.strictEqual(after.board[othelloCoordsToIndex(3, 3)], 'B');
  assert.strictEqual(after.blackCount, 4);
  assert.strictEqual(after.whiteCount, 1);
  assert.strictEqual(after.currentTurnSeat, 1);
  console.log('✓ 2. Posisi awal standar, Hitam jalan pertama & validasi ilegal lolos');
}

function testAllEightDirectionsAndWaveFlip(): void {
  const engine = new OthelloEngine(
    'test-8dir',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true }
  );
  engine.syncSeats(makeHumanSeats());
  engine.startGame();

  // Uji tiap 1 dari 8 arah secara individual + panjang 2 keping untuk wave-flip
  const centerR = 3;
  const centerC = 3;
  const centerIdx = othelloCoordsToIndex(centerR, centerC);

  for (const [dr, dc] of OTHELLO_DIRECTIONS) {
    const cells = emptyCells();
    const w1 = othelloCoordsToIndex(centerR + dr, centerC + dc);
    const w2 = othelloCoordsToIndex(centerR + dr * 2, centerC + dc * 2);
    const bEnd = othelloCoordsToIndex(centerR + dr * 3, centerC + dc * 3);
    cells[w1] = 'W';
    cells[w2] = 'W';
    cells[bEnd] = 'B';

    engine.setBoardForTest(cells, 'B');
    const res = engine.handleAction(0, { type: 'place_disc', index: centerIdx });
    assert.strictEqual(res.ok, true, `Arah (${dr},${dc}) harus legal`);
    const st = engine.getClientStateForViewer(0);
    assert.strictEqual(st.board[w1], 'B', `Keping step 1 arah (${dr},${dc}) harus terbalik`);
    assert.strictEqual(st.board[w2], 'B', `Keping step 2 arah (${dr},${dc}) harus terbalik`);
    assert.deepStrictEqual(
      st.lastMove?.flippedSteps,
      [1, 2],
      `Urutan wave-flip arah (${dr},${dc}) harus [1, 2]`
    );
  }

  // Uji pembalikan SEREMPAK di seluruh 8 arah sekaligus dalam 1 langkah (total 16 keping terbalik!)
  const starBoard = emptyCells();
  for (const [dr, dc] of OTHELLO_DIRECTIONS) {
    starBoard[othelloCoordsToIndex(centerR + dr, centerC + dc)] = 'W';
    starBoard[othelloCoordsToIndex(centerR + dr * 2, centerC + dc * 2)] = 'W';
    starBoard[othelloCoordsToIndex(centerR + dr * 3, centerC + dc * 3)] = 'B';
  }
  engine.setBoardForTest(starBoard, 'B');
  const resAll = engine.handleAction(0, { type: 'place_disc', index: centerIdx });
  assert.strictEqual(resAll.ok, true);
  const stAll = engine.getClientStateForViewer(0);
  assert.strictEqual(stAll.lastMove?.flippedIndices.length, 16, 'Semua 16 keping di 8 arah harus dibalik');
  // Pastikan 8 keping pertama berjarak step=1, 8 keping berikutnya berjarak step=2 (wave-flip murni!)
  assert.deepStrictEqual(
    stAll.lastMove?.flippedSteps,
    [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2]
  );
  console.log('✓ 3. Pembalikan penuh 8 arah (tunggal & serempak 16 keping) + urutan wave-flip lolos');
}

function testAutoPassNotification(): void {
  const systemMessages: string[] = [];
  const engine = new OthelloEngine(
    'test-autopass',
    {
      onStateChange: () => {},
      onSystemMessage: (msg) => systemMessages.push(msg),
    },
    { instantMode: true }
  );
  engine.syncSeats(makeHumanSeats());
  engine.startGame();

  // Skenario: Baris 0: [0]=B, [1]=W, [2]=kosong (Hitam akan taruh di [2] -> membalik [1] menjadi B).
  // Baris 1: [8]=W, [9]=B -> setelah Hitam taruh di (0,2), Putih di (1,0) tidak punya kotak legal manapun,
  // sementara Hitam masih punya langkah legal di (2,0) menjepit (1,0)!
  const cells = emptyCells();
  cells[othelloCoordsToIndex(0, 0)] = 'B';
  cells[othelloCoordsToIndex(0, 1)] = 'W';
  // Putih terisolasi di (1,0) diapit Hitam di (0,0) dan (1,1)
  cells[othelloCoordsToIndex(1, 0)] = 'W';
  cells[othelloCoordsToIndex(0, 3)] = 'B';

  engine.setBoardForTest(cells, 'B');
  // Hitam taruh di (0,2) -> balik (0,1). Sekarang Putih cuma punya (1,0):
  // - Atas (0,0)=B -> tidak ada kosong di balik B
  // - Bawah (2,0)=kosong -> arah selatan kosong (tidak menjepit B)
  // - Kanan (1,1)=kosong -> tidak menjepit B
  // Jadi Putih 0 langkah legal! Sementara Hitam bisa taruh di (2,0) menjepit (1,0) terhadap (0,0)!
  const res = engine.handleAction(0, { type: 'place_disc', index: othelloCoordsToIndex(0, 2) });
  assert.strictEqual(res.ok, true);

  const st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.phase, 'playing');
  assert.strictEqual(st.currentTurnSeat, 0, 'Giliran harus tetap di Hitam setelah Putih Auto-Pass');
  assert.ok(st.lastPassEvent !== null, 'lastPassEvent harus terisi saat Auto-Pass');
  assert.strictEqual(st.lastPassEvent?.passedSeat, 1);
  assert.strictEqual(st.lastPassEvent?.passedDisc, 'W');
  assert.strictEqual(st.lastPassEvent?.nextSeat, 0);
  assert.ok(
    systemMessages.some((m) => m.includes('Auto-Pass')),
    'Pesan sistem Auto-Pass harus dikirim'
  );
  console.log('✓ 4. Auto-Pass otomatis dengan notifikasi jelas lolos');
}

function testWinBoardFullDoublePassAndDraw(): void {
  const announcements: ResortAnnouncementInput[] = [];
  const engine = new OthelloEngine(
    'test-endings',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
      onResortAnnouncement: (ev) => announcements.push(ev),
    },
    { instantMode: true }
  );
  engine.syncSeats(makeHumanSeats());
  engine.startGame();

  // 5A. Menang karena papan penuh 64 kotak + broadcast Live Atrium Ticker
  const fullMinusOne = new Array<OthelloCell>(64).fill('B');
  fullMinusOne[0] = null; // (0,0) kosong
  fullMinusOne[1] = 'W';  // (0,1) Putih
  // Sisanya 62 Hitam -> Hitam taruh di (0,0) membalik (0,1) => 64 Hitam vs 0 Putih
  engine.setBoardForTest(fullMinusOne, 'B');
  assert.strictEqual(engine.handleAction(0, { type: 'place_disc', index: 0 }).ok, true);

  const stFull = engine.getClientStateForViewer(0);
  assert.strictEqual(stFull.phase, 'round_end');
  assert.strictEqual(stFull.roundSummary?.reason, 'board_full');
  assert.strictEqual(stFull.roundSummary?.winnerSeat, 0);
  assert.strictEqual(stFull.roundSummary?.blackCount, 64);
  assert.strictEqual(stFull.roundSummary?.whiteCount, 0);
  assert.strictEqual(announcements.length, 1, 'Pemenang harus di-broadcast ke Live Atrium Ticker');

  // 5B. Seri (Draw) 32-32 saat papan penuh (langkah terakhir di H1 membalik tepat 1 keping G1)
  const exactDrawBoard = new Array<OthelloCell>(64).fill('W');
  exactDrawBoard[othelloCoordsToIndex(0, 7)] = null; // H1 kosong terakhir
  exactDrawBoard[othelloCoordsToIndex(0, 6)] = 'W';  // G1 akan dibalik
  exactDrawBoard[othelloCoordsToIndex(0, 5)] = 'B';  // F1 anchor barat (B #1)
  // Isi 29 keping Hitam lainnya di luar kolom 7 & anti-diagonal (r+c !== 7) sehingga hanya G1 yang terbalik
  let extraBlacks = 0;
  for (let r = 2; r < 8 && extraBlacks < 29; r++) {
    for (let c = 0; c < 7 && extraBlacks < 29; c++) {
      if (r + c === 7) continue; // hindari anti-diagonal dari (0,7)
      exactDrawBoard[othelloCoordsToIndex(r, c)] = 'B';
      extraBlacks++;
    }
  }
  assert.strictEqual(extraBlacks, 29);
  engine.setBoardForTest(exactDrawBoard, 'B');
  assert.strictEqual(
    engine.handleAction(0, { type: 'place_disc', index: othelloCoordsToIndex(0, 7) }).ok,
    true
  );
  const stDraw = engine.getClientStateForViewer(0);
  assert.strictEqual(stDraw.phase, 'round_end');
  assert.strictEqual(stDraw.roundSummary?.isDraw, true);
  assert.strictEqual(stDraw.roundSummary?.winnerSeat, null);
  assert.strictEqual(stDraw.roundSummary?.blackCount, 32);
  assert.strictEqual(stDraw.roundSummary?.whiteCount, 32);

  // 5C. Akhir permainan karena double-pass (papan belum penuh tapi keduanya tak bisa jalan)
  const doublePassBoard = emptyCells();
  doublePassBoard[0] = 'B';
  doublePassBoard[1] = 'W';
  // (0,2) kosong -> Hitam taruh di (0,2), balik (0,1) menjadi B -> tersisa hanya keping B, 0 Putih -> keduanya tak ada langkah!
  engine.setBoardForTest(doublePassBoard, 'B');
  assert.strictEqual(engine.handleAction(0, { type: 'place_disc', index: 2 }).ok, true);
  const stDoublePass = engine.getClientStateForViewer(0);
  assert.strictEqual(stDoublePass.phase, 'round_end');
  assert.strictEqual(stDoublePass.roundSummary?.reason, 'double_pass');
  assert.strictEqual(stDoublePass.roundSummary?.winnerSeat, 0);
  assert.strictEqual(stDoublePass.roundSummary?.blackCount, 3);
  assert.strictEqual(stDoublePass.roundSummary?.whiteCount, 0);

  console.log('✓ 5. Kondisi menang papan penuh, double-pass, seri (32–32), & Live Ticker lolos');
}

function testHardCornerPriorityAndEndgameExactSolver(): void {
  // 6A. Hard AI harus merebut sudut A1 (index 0) ketika tersedia dibanding X-square / kotak biasa
  const cornerBoard = emptyCells();
  cornerBoard[othelloCoordsToIndex(0, 1)] = 'W';
  cornerBoard[othelloCoordsToIndex(0, 2)] = 'B';
  cornerBoard[othelloCoordsToIndex(1, 1)] = 'W';
  cornerBoard[othelloCoordsToIndex(2, 2)] = 'B';
  cornerBoard[othelloCoordsToIndex(3, 3)] = 'W';
  cornerBoard[othelloCoordsToIndex(3, 4)] = 'B';
  cornerBoard[othelloCoordsToIndex(4, 3)] = 'B';
  cornerBoard[othelloCoordsToIndex(4, 4)] = 'W';
  const fastCorner = cellsToFastBoard(cornerBoard);
  const hardPick = getOthelloBotStrategy('hard').chooseMove({
    board: fastCorner,
    side: FAST_BLACK,
  });
  assert.strictEqual(hardPick, 0, 'Hard AI harus memprioritaskan sudut A1 (index 0)');

  // 6B. Endgame Exact Solver saat sisa kotak kosong <= 10 (6 kotak kosong)
  const endgameCells = new Array<OthelloCell>(64).fill('W');
  for (let i = 0; i < 34; i++) endgameCells[i] = 'B';
  // Kosongkan 6 kotak terakhir (58..63) dengan jalur jepit jelas untuk Hitam
  endgameCells[56] = 'B';
  endgameCells[57] = 'W';
  endgameCells[58] = null;
  endgameCells[59] = null;
  endgameCells[60] = null;
  endgameCells[61] = null;
  endgameCells[62] = null;
  endgameCells[63] = null;
  // Pastikan kolom 7 punya anchor Hitam di baris 5 agar beberapa langkah tersedia
  endgameCells[othelloCoordsToIndex(5, 2)] = 'B';
  endgameCells[othelloCoordsToIndex(6, 2)] = 'W';
  const fastEnd = cellsToFastBoard(endgameCells);
  const unbeatable = new UnbeatableOthelloStrategy();
  const solved = unbeatable.solveEndgameMove(fastEnd, FAST_BLACK);
  assert.ok(solved !== null, 'Endgame Exact Solver harus menemukan langkah eksak');
  assert.ok(solved!.exactDiff > 0, `Endgame Exact Solver harus menang (diff=${solved!.exactDiff})`);

  console.log(
    `✓ 6. Hard AI prioritas sudut & Endgame Exact Solver (≤10 kosong, exactDiff=${solved!.exactDiff}) lolos`
  );
}

function testTwentyMatchesUnbeatableVsEasy(): void {
  const totalMatches = 20;
  let unbeatableWins = 0;
  let easyWins = 0;
  let draws = 0;
  let totalDiscMargin = 0;

  const startMs = Date.now();

  for (let m = 0; m < totalMatches; m++) {
    const unbeatableIsBlack = m < 10;
    const blackDiff: CpuDifficulty = unbeatableIsBlack ? 'unbeatable' : 'easy';
    const whiteDiff: CpuDifficulty = unbeatableIsBlack ? 'easy' : 'unbeatable';

    const engine = new OthelloEngine(
      `sim-${m + 1}`,
      { onStateChange: () => {}, onSystemMessage: () => {} },
      {
        instantMode: true,
        rng: createSeededRng(20261229 + m * 97),
        aiTimeBudgetMs: 65,
      }
    );

    engine.syncSeats(makeBotSeats(blackDiff, whiteDiff));
    engine.startGame();

    const finalState = engine.getClientStateForViewer(null);
    assert.strictEqual(
      finalState.phase,
      'round_end',
      `Match #${m + 1} harus berakhir tuntas (phase=${finalState.phase})`
    );

    const summary = finalState.roundSummary!;
    const uSeat: 0 | 1 = unbeatableIsBlack ? 0 : 1;
    const uDiscs = unbeatableIsBlack ? summary.blackCount : summary.whiteCount;
    const eDiscs = unbeatableIsBlack ? summary.whiteCount : summary.blackCount;
    totalDiscMargin += uDiscs - eDiscs;

    if (summary.isDraw) {
      draws++;
    } else if (summary.winnerSeat === uSeat) {
      unbeatableWins++;
    } else {
      easyWins++;
    }
  }

  const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);
  const avgMargin = (totalDiscMargin / totalMatches).toFixed(1);

  console.log(
    `✓ 7. Simulasi 20 pertandingan Unbeatable vs Easy selesai dalam ${elapsedSec}s: ` +
      `Unbeatable=${unbeatableWins} menang, Easy=${easyWins} menang, Seri=${draws} (rata-rata margin +${avgMargin} keping)`
  );

  assert.ok(
    unbeatableWins >= 18 && unbeatableWins > easyWins * 5,
    `CPU Unbeatable harus mendominasi Easy (hasil: ${unbeatableWins}/${totalMatches})`
  );
}

async function main(): Promise<void> {
  console.log('=== Menjalankan Pengujian Otomatis 3D Othello (Reversi) ===');
  testRegistryAndRoom();
  testInitialPositionAndValidation();
  testAllEightDirectionsAndWaveFlip();
  testAutoPassNotification();
  testWinBoardFullDoublePassAndDraw();
  testHardCornerPriorityAndEndgameExactSolver();
  testTwentyMatchesUnbeatableVsEasy();
  console.log('=== SEMUA PENGUJIAN 3D OTHELLO LOLOS 100%! ===');
}

void main();
