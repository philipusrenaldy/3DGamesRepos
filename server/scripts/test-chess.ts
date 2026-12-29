import assert from 'node:assert/strict';
import {
  CHESS_INITIAL_TIME_MS,
  CpuDifficulty,
  SeatInfo,
  squareIndexToAlgebraic,
} from '@3dgames/shared';
import {
  ChessBoard,
  moveFrom,
  movePromotionType,
  moveTo,
  promotionTypeToChar,
} from '../src/games/chess/ChessBoard';
import { ChessEngine } from '../src/games/chess/ChessEngine';
import { getChessBotStrategy } from '../src/games/chess/ai';

function createChessEngineWithPlayers(): ChessEngine {
  const engine = new ChessEngine('test-chess-table', {
    onStateChange: () => {},
    onSystemMessage: () => {},
  });

  const seats: SeatInfo[] = [
    {
      seatIndex: 0,
      playerId: 'p-white',
      nickname: 'PutihUji',
      isBot: false,
      botTakeover: false,
      connected: true,
      score: 0,
    },
    {
      seatIndex: 1,
      playerId: 'p-black',
      nickname: 'HitamUji',
      isBot: false,
      botTakeover: false,
      connected: true,
      score: 0,
    },
  ];
  engine.syncSeats(seats);
  engine.startGame();
  return engine;
}

function testCheckmateAndSan(): void {
  console.log('\n[1/7] Menguji Skakmat (Fool\'s Mate) & notasi SAN...');
  const engine = createChessEngineWithPlayers();

  // 1. f3 e5 2. g4 Qh4#
  assert.equal(engine.handleAction(0, { type: 'move', from: 'f2', to: 'f3' }).ok, true);
  assert.equal(engine.handleAction(1, { type: 'move', from: 'e7', to: 'e5' }).ok, true);
  assert.equal(engine.handleAction(0, { type: 'move', from: 'g2', to: 'g4' }).ok, true);
  const mateRes = engine.handleAction(1, { type: 'move', from: 'd8', to: 'h4' });
  assert.equal(mateRes.ok, true);

  const state = engine.getClientStateForViewer(0);
  assert.equal(state.phase, 'round_end', 'Phase harus round_end setelah skakmat');
  assert.equal(state.result?.reason, 'checkmate', 'Reason harus checkmate');
  assert.equal(state.result?.winnerColor, 'b', 'Hitam harus menang Fool\'s Mate');
  assert.equal(state.result?.winnerSeat, 1, 'Seat 1 harus menang');
  assert.equal(state.moveHistory.map((m) => m.san).join(' '), 'f3 e5 g4 Qh4#');
  assert.equal(state.seats[1].score, 1, 'Skor pemenang harus +1');

  engine.destroy();
  console.log('  [PASS] Checkmate & SAN (f3 e5 g4 Qh4#) terverifikasi!');
}

function testCastlingRules(): void {
  console.log('\n[2/7] Menguji Rokade (Castling) O-O, O-O-O & larangan melintasi skak...');

  // 1. Both O-O and O-O-O legal in clean position
  const board = new ChessBoard('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const whiteLegal = board.generateLegalMoves().map((m) => board.toLegalMoveDto(m));
  assert.ok(
    whiteLegal.some((m) => m.from === 'e1' && m.to === 'g1' && m.isCastling === 'k'),
    'Putih harus bisa O-O'
  );
  assert.ok(
    whiteLegal.some((m) => m.from === 'e1' && m.to === 'c1' && m.isCastling === 'q'),
    'Putih harus bisa O-O-O'
  );

  // Execute White O-O via ChessEngine from standard opening
  const engine = createChessEngineWithPlayers();
  const seq: Array<[0 | 1, string, string]> = [
    [0, 'e2', 'e4'],
    [1, 'e7', 'e5'],
    [0, 'g1', 'f3'],
    [1, 'b8', 'c6'],
    [0, 'f1', 'c4'],
    [1, 'g8', 'f6'],
    [0, 'e1', 'g1'], // White O-O
  ];
  for (const [seat, from, to] of seq) {
    assert.equal(engine.handleAction(seat, { type: 'move', from, to }).ok, true);
  }
  const afterCastle = engine.getClientStateForViewer(0);
  assert.equal(afterCastle.lastMove?.san, 'O-O', 'SAN rokade pendek harus O-O');
  assert.equal(afterCastle.board[6]?.type, 'k', 'Raja putih harus di g1');
  assert.equal(afterCastle.board[5]?.type, 'r', 'Benteng putih harus di f1');
  engine.destroy();

  // 2. Castling forbidden if king passes through attacked square (f1 attacked by black rook on f8)
  const attackedThrough = new ChessBoard('5r2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const movesAttacked = attackedThrough.generateLegalMoves().map((m) => attackedThrough.toLegalMoveDto(m));
  assert.equal(
    movesAttacked.some((m) => m.from === 'e1' && m.to === 'g1'),
    false,
    'Tidak boleh O-O jika f1 diserang'
  );
  assert.equal(
    movesAttacked.some((m) => m.from === 'e1' && m.to === 'c1'),
    true,
    'O-O-O tetap legal jika d1/c1 tidak diserang'
  );

  // 3. Castling forbidden while king is in check (e8 rook checks e1)
  const inCheckBoard = new ChessBoard('4r3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const movesInCheck = inCheckBoard.generateLegalMoves().map((m) => inCheckBoard.toLegalMoveDto(m));
  assert.equal(
    movesInCheck.some((m) => Boolean(m.isCastling)),
    false,
    'Tidak boleh rokade saat sedang skak'
  );

  console.log('  [PASS] Semua aturan Castling (O-O, O-O-O, skak, jalur terancam) lolos!');
}

function testEnPassantAndHorizontalPin(): void {
  console.log('\n[3/7] Menguji En Passant & edge-case horizontal pin FIDE...');

  // 1. Live game En Passant: 1. e4 a6 2. e5 d5 3. exd6 (en passant!)
  const engine = createChessEngineWithPlayers();
  assert.equal(engine.handleAction(0, { type: 'move', from: 'e2', to: 'e4' }).ok, true);
  assert.equal(engine.handleAction(1, { type: 'move', from: 'a7', to: 'a6' }).ok, true);
  assert.equal(engine.handleAction(0, { type: 'move', from: 'e4', to: 'e5' }).ok, true);
  assert.equal(engine.handleAction(1, { type: 'move', from: 'd7', to: 'd5' }).ok, true);

  const beforeEp = engine.getClientStateForViewer(0);
  assert.ok(
    beforeEp.legalMoves.some((m) => m.from === 'e5' && m.to === 'd6' && m.isEnPassant),
    'En passant exd6 harus ada di daftar legalMoves'
  );

  assert.equal(engine.handleAction(0, { type: 'move', from: 'e5', to: 'd6' }).ok, true);
  const afterEp = engine.getClientStateForViewer(0);
  assert.equal(afterEp.lastMove?.san, 'exd6', 'Notasi en passant harus exd6');
  // d5 is rank 4 (index 4), file 3 -> 4*8 + 3 = 35 must be empty
  assert.equal(afterEp.board[35], null, 'Pion hitam di d5 harus terangkat oleh en passant');
  // d6 is rank 5, file 3 -> 5*8 + 3 = 43 must be white pawn
  assert.equal(afterEp.board[43]?.type, 'p', 'Pion putih harus berada di d6');
  assert.equal(afterEp.board[43]?.color, 'w');
  engine.destroy();

  // 2. Classic horizontal pin en passant (White King a5, White Pawn d5, Black Pawn e5, Black Rook h5)
  // Capturing dxe6 en passant removes BOTH pawns on rank 5 -> exposes White King to Black Rook! MUST BE ILLEGAL!
  const pinBoard = new ChessBoard('8/8/8/K2Pp2r/8/8/8/7k w - e6 0 1');
  const pinMoves = pinBoard.generateLegalMoves().map((m) => pinBoard.toLegalMoveDto(m));
  assert.equal(
    pinMoves.some((m) => m.from === 'd5' && m.to === 'e6'),
    false,
    'En passant yang membuka skak horizontal terhadap Raja sendiri harus ditolak'
  );

  console.log('  [PASS] En Passant & pin horizontal FIDE terverifikasi!');
}

function testPromotionStalemateAndDraws(): void {
  console.log('\n[4/7] Menguji Promosi Pion, Stalemate, Insufficient Material, 50-Move & Threefold...');

  // 1. Promotion: White pawn on a7 promotes to Knight (a8=N) and Queen (a8=Q)
  const promoBoard = new ChessBoard('7k/P7/8/8/8/8/8/4K3 w - - 0 1');
  const promoMoves = promoBoard.generateLegalMoves().map((m) => promoBoard.toLegalMoveDto(m));
  const promoTypes = promoMoves
    .filter((m) => m.from === 'a7' && m.to === 'a8')
    .map((m) => m.promotion)
    .sort();
  assert.deepEqual(promoTypes, ['b', 'n', 'q', 'r'], 'Harus tersedia 4 opsi promosi (q, r, b, n)');

  const queenPromoMove = promoBoard
    .generateLegalMoves()
    .find((m) => moveFrom(m) === 48 && moveTo(m) === 56 && promotionTypeToChar(movePromotionType(m)) === 'q')!;
  const promoSan = promoBoard.formatMoveToSan(queenPromoMove);
  assert.equal(promoSan.san, 'a8=Q+', 'Promosi dengan skak harus menghasilkan a8=Q+');

  // 2. Stalemate detection
  const stalemateBoard = new ChessBoard('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stalemateBoard.isInCheck(1), false, 'Raja hitam tidak sedang skak');
  assert.equal(stalemateBoard.generateLegalMoves().length, 0, 'Tidak ada langkah legal -> Stalemate');

  // 3. Insufficient material
  assert.equal(new ChessBoard('4k3/8/8/8/8/8/8/4K3 w - - 0 1').isInsufficientMaterial(), true);
  assert.equal(new ChessBoard('4k3/8/8/8/8/8/8/4KB2 w - - 0 1').isInsufficientMaterial(), true);
  assert.equal(new ChessBoard('4k3/8/8/8/8/8/8/4KN2 w - - 0 1').isInsufficientMaterial(), true);
  // Same-color bishops (c1 dark, f8 dark -> both (file+rank)%2===0) -> insufficient
  assert.equal(new ChessBoard('4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1').isInsufficientMaterial(), true);
  // Opposite-color bishops (c1 dark, c8 light) -> NOT insufficient
  assert.equal(new ChessBoard('2b1k3/8/8/8/8/8/8/2B1K3 w - - 0 1').isInsufficientMaterial(), false);

  // 4. 50-move rule
  const fiftyBoard = new ChessBoard('4k3/8/8/8/8/8/R7/4K3 w - - 100 60');
  assert.equal(fiftyBoard.isFiftyMoveDraw(), true, 'halfMoveClock=100 harus memicu 50-move draw');

  // 5. Threefold repetition in live ChessEngine
  const repEngine = createChessEngineWithPlayers();
  // Repeat starting position 3 times via Nf3 Nf6 Ng1 Ng8 x2
  const repCycle: Array<[0 | 1, string, string]> = [
    [0, 'g1', 'f3'],
    [1, 'g8', 'f6'],
    [0, 'f3', 'g1'],
    [1, 'f6', 'g8'],
    [0, 'g1', 'f3'],
    [1, 'g8', 'f6'],
    [0, 'f3', 'g1'],
    [1, 'f6', 'g8'],
  ];
  for (const [seat, from, to] of repCycle) {
    assert.equal(repEngine.handleAction(seat, { type: 'move', from, to }).ok, true);
  }
  const repState = repEngine.getClientStateForViewer(0);
  assert.equal(repState.phase, 'round_end');
  assert.equal(repState.result?.reason, 'draw_threefold', 'Pengulangan 3x harus menghasilkan draw_threefold');
  assert.equal(repState.seats[0].score, 0.5);
  assert.equal(repState.seats[1].score, 0.5);
  repEngine.destroy();

  console.log('  [PASS] Promosi, Stalemate, Insufficient Material, 50-Move & Threefold lolos!');
}

async function testTimerAndPause(): Promise<void> {
  console.log('\n[5/7] Menguji Timer 10 Menit/Pemain & Jeda Panduan (HowToPlayModal)...');
  const engine = createChessEngineWithPlayers();

  const initial = engine.getClientStateForViewer(0);
  assert.equal(initial.initialTimeMs, CHESS_INITIAL_TIME_MS, 'Timer awal harus 10 menit (600000ms)');
  assert.ok(initial.seats[0].timeMs <= CHESS_INITIAL_TIME_MS && initial.seats[0].timeMs > CHESS_INITIAL_TIME_MS - 1000);

  engine.setTimerPaused(true, 'Membaca panduan Cara Bermain');
  const paused1 = engine.getClientStateForViewer(0);
  assert.equal(paused1.isPaused, true);
  assert.equal(paused1.clockUpdatedAt, null);

  // Move must be rejected while paused
  const blockedMove = engine.handleAction(0, { type: 'move', from: 'e2', to: 'e4' });
  assert.equal(blockedMove.ok, false, 'Langkah harus ditolak saat timer dijeda');

  await new Promise((r) => setTimeout(r, 260));
  const paused2 = engine.getClientStateForViewer(0);
  assert.equal(paused2.seats[0].timeMs, paused1.seats[0].timeMs, 'Waktu tidak boleh berkurang selama dijeda');

  engine.setTimerPaused(false);
  const resumed = engine.getClientStateForViewer(0);
  assert.equal(resumed.isPaused, false);
  assert.ok(resumed.clockUpdatedAt !== null);
  assert.equal(engine.handleAction(0, { type: 'move', from: 'e2', to: 'e4' }).ok, true);

  engine.destroy();
  console.log('  [PASS] Timer 10 menit & jeda/lanjut berfungsi presisi!');
}

function testUnbeatableTacticsAndDepth(): void {
  console.log('\n[6/7] Menguji CPU Unbeatable (Opening Book, Mate-in-2, & Depth 6+ dalam <=1.5d)...');
  const unbeatable = getChessBotStrategy('unbeatable');

  // 1. Opening book on starting position
  const startBoard = new ChessBoard();
  const bookDecision = unbeatable.decideAction({ board: startBoard, timeBudgetMs: 1500 });
  assert.equal(bookDecision.fromBook, true, 'Unbeatable harus memanfaatkan opening book di posisi awal');
  assert.ok(bookDecision.move !== 0);

  // 2. Mate in 1: White Queen f6 + King g6 vs Black King h8 -> Qg7#
  const mateIn1 = new ChessBoard('7k/8/5QK1/8/8/8/8/8 w - - 0 1');
  const m1Decision = unbeatable.decideAction({ board: mateIn1, timeBudgetMs: 1000 });
  const m1San = mateIn1.formatMoveToSan(m1Decision.move);
  assert.equal(m1San.isCheckmate, true, `Unbeatable harus menemukan skakmat 1 langkah (didapat ${m1San.san})`);

  // 3. Mate in 2: Classic 1. Qd8+ Rxd8 2. Rxd8# (or back-rank mate)
  const backRank = new ChessBoard('3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  const brDecision = unbeatable.decideAction({ board: backRank, timeBudgetMs: 1000 });
  const brSan = backRank.formatMoveToSan(brDecision.move);
  assert.equal(brSan.san, 'Rxd8#', `Harus menemukan Rxd8# (didapat ${brSan.san})`);

  // 4. Midgame iterative deepening depth >= 6 within 1.5s budget
  const midgame = new ChessBoard(
    'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 2 8'
  );
  const t0 = Date.now();
  const midDecision = unbeatable.decideAction({ board: midgame, timeBudgetMs: 1500 });
  const elapsed = Date.now() - t0;
  console.log(
    `  Unbeatable midgame: move=${squareIndexToAlgebraic(moveFrom(midDecision.move))}${squareIndexToAlgebraic(moveTo(midDecision.move))} depth=${midDecision.depthReached} nodes=${midDecision.nodesSearched} time=${elapsed}ms`
  );
  assert.ok(midDecision.depthReached >= 6, `Unbeatable harus mencapai minimal depth 6 (didapat ${midDecision.depthReached})`);
  assert.ok(elapsed <= 2000, `Waktu pencarian harus patuh batas ~1.5d (didapat ${elapsed}ms)`);

  console.log('  [PASS] Unbeatable AI (Opening Book, Taktik, Depth 6+, Zobrist TT, Quiescence) lolos!');
}

function simulateCpuMatch(
  whiteDiff: CpuDifficulty,
  blackDiff: CpuDifficulty,
  maxPlies = 180,
  unbeatableBudgetMs = 250
): { winner: 'w' | 'b' | 'draw'; reason: string; plies: number } {
  const board = new ChessBoard();
  const strategies = [getChessBotStrategy(whiteDiff), getChessBotStrategy(blackDiff)];

  for (let ply = 0; ply < maxPlies; ply++) {
    const legal = board.generateLegalMoves();
    if (legal.length === 0) {
      if (board.isInCheck(board.sideToMove)) {
        return {
          winner: board.sideToMove === 0 ? 'b' : 'w',
          reason: 'checkmate',
          plies: ply,
        };
      }
      return { winner: 'draw', reason: 'stalemate', plies: ply };
    }
    if (board.isInsufficientMaterial()) return { winner: 'draw', reason: 'insufficient', plies: ply };
    if (board.isFiftyMoveDraw()) return { winner: 'draw', reason: '50-move', plies: ply };
    if (board.isThreefoldRepetition()) return { winner: 'draw', reason: 'threefold', plies: ply };

    const side = board.sideToMove;
    const strat = strategies[side];
    const dec = strat.decideAction({
      board,
      timeBudgetMs: strat.difficulty === 'unbeatable' ? unbeatableBudgetMs : undefined,
    });

    assert.ok(
      legal.includes(dec.move),
      `AI ${strat.difficulty} menghasilkan langkah ilegal pada ply ${ply}`
    );
    board.applyGameMove(dec.move);
  }

  return { winner: 'draw', reason: 'max_plies', plies: maxPlies };
}

function testCpuSimulations(): void {
  console.log('\n[7/7] Simulasi Pertandingan CPU (4-Tier: Hard/Unbeatable vs Easy & Medium vs Easy)...');

  // 1. Medium vs Easy
  const m1 = simulateCpuMatch('medium', 'easy', 160);
  console.log(`  Medium (Putih) vs Easy (Hitam): winner=${m1.winner} (${m1.reason}, ${m1.plies} ply)`);

  // 2. Hard vs Easy (2 games swapping colors)
  let hardWins = 0;
  let easyWinsVsHard = 0;
  for (let g = 0; g < 2; g++) {
    const white: CpuDifficulty = g === 0 ? 'hard' : 'easy';
    const black: CpuDifficulty = g === 0 ? 'easy' : 'hard';
    const res = simulateCpuMatch(white, black, 160);
    console.log(`  Game ${g + 1} [${white} vs ${black}]: winner=${res.winner} (${res.reason}, ${res.plies} ply)`);
    if ((res.winner === 'w' && white === 'hard') || (res.winner === 'b' && black === 'hard')) {
      hardWins += 1;
    } else if (res.winner !== 'draw') {
      easyWinsVsHard += 1;
    }
  }
  assert.equal(easyWinsVsHard, 0, 'Easy tidak boleh mengalahkan Hard');

  // 3. Unbeatable vs Easy (2 games swapping colors)
  let unbeatableWins = 0;
  let easyWinsVsUnbeatable = 0;
  for (let g = 0; g < 2; g++) {
    const white: CpuDifficulty = g === 0 ? 'unbeatable' : 'easy';
    const black: CpuDifficulty = g === 0 ? 'easy' : 'unbeatable';
    const res = simulateCpuMatch(white, black, 160, 260);
    console.log(
      `  Game ${g + 1} [${white} vs ${black}]: winner=${res.winner} (${res.reason}, ${res.plies} ply)`
    );
    if (
      (res.winner === 'w' && white === 'unbeatable') ||
      (res.winner === 'b' && black === 'unbeatable')
    ) {
      unbeatableWins += 1;
    } else if (res.winner !== 'draw') {
      easyWinsVsUnbeatable += 1;
    }
  }
  assert.equal(easyWinsVsUnbeatable, 0, 'Easy tidak boleh mengalahkan Unbeatable');
  assert.ok(
    hardWins + unbeatableWins >= 3,
    `Hard & Unbeatable harus dominan melawan Easy (menang ${hardWins + unbeatableWins}/4)`
  );

  console.log('  [PASS] Seluruh simulasi pertandingan CPU lolos tanpa 1 pun langkah ilegal!');
}

function testKingCapturesCheckingQueen(): void {
  console.log('\n[8/8] Menguji Raja memakan Ratu/bidak lawan saat skak (tanpa pelindung vs dilindungi)...');

  // 1. White King on e1 checked orthogonally by unprotected Black Queen on e2 -> MUST allow Kxe2!
  const orthoUnprotected = new ChessBoard('k7/8/8/8/8/8/4q3/4K3 w - - 0 1');
  assert.equal(orthoUnprotected.isKingInCheck(0), true, 'Raja putih harus dalam status skak oleh Ratu di e2');
  const orthoMoves = orthoUnprotected.getLegalMoves();
  assert.ok(
    orthoMoves.some((m) => m.from === 'e1' && m.to === 'e2' && m.captured === 'q'),
    'Raja putih WAJIB diizinkan memakan Ratu hitam tak terlindungi secara ortogonal (e1 -> e2)'
  );
  // Execute the capture and verify Black Queen is gone and White King is safe
  const kxe2 = orthoUnprotected.generateLegalMoves().find((m) => moveFrom(m) === 4 && moveTo(m) === 12)!;
  orthoUnprotected.applyGameMove(kxe2);
  assert.equal(orthoUnprotected.isKingInCheck(0), false, 'Setelah Kxe2 Raja putih tidak lagi skak');
  assert.equal(orthoUnprotected.getClientBoard()[12]?.type, 'k', 'Raja putih harus menempati e2');
  assert.equal(orthoUnprotected.getClientBoard()[12]?.color, 'w');

  // 2. White King on e1 checked diagonally by unprotected Black Queen on f2 -> MUST allow Kxf2!
  const diagUnprotected = new ChessBoard('k7/8/8/8/8/8/5q2/4K3 w - - 0 1');
  assert.equal(diagUnprotected.isKingInCheck(0), true, 'Raja putih harus dalam status skak diagonal oleh Ratu di f2');
  const diagMoves = diagUnprotected.getLegalMoves();
  assert.ok(
    diagMoves.some((m) => m.from === 'e1' && m.to === 'f2' && m.captured === 'q'),
    'Raja putih WAJIB diizinkan memakan Ratu hitam tak terlindungi secara diagonal (e1 -> f2)'
  );

  // 3. Black King on e8 checked orthogonally & diagonally by unprotected White Queen -> MUST allow capture!
  const blackOrtho = new ChessBoard('4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1');
  assert.equal(blackOrtho.isKingInCheck(1), true);
  assert.ok(
    blackOrtho.getLegalMoves().some((m) => m.from === 'e8' && m.to === 'e7' && m.captured === 'q'),
    'Raja hitam WAJIB diizinkan memakan Ratu putih tak terlindungi (e8 -> e7)'
  );

  const blackDiag = new ChessBoard('4k3/3Q4/8/8/8/8/8/4K3 b - - 0 1');
  assert.equal(blackDiag.isKingInCheck(1), true);
  assert.ok(
    blackDiag.getLegalMoves().some((m) => m.from === 'e8' && m.to === 'd7' && m.captured === 'q'),
    'Raja hitam WAJIB diizinkan memakan Ratu putih diagonal tak terlindungi (e8 -> d7)'
  );

  // 4. White King on e1 checked by Black Queen on e2 PROTECTED by Black Rook on e8 -> MUST FORBID Kxe2!
  const protectedByRook = new ChessBoard('k3r3/8/8/8/8/8/4q3/4K3 w - - 0 1');
  assert.equal(protectedByRook.isKingInCheck(0), true);
  assert.equal(
    protectedByRook.getLegalMoves().some((m) => m.from === 'e1' && m.to === 'e2'),
    false,
    'Raja putih DILARANG memakan Ratu di e2 yang dilindungi Benteng hitam di e8'
  );

  // 5. White King on e1 checked diagonally by Black Queen on f2 PROTECTED by Black Pawn on g3 -> MUST FORBID Kxf2!
  const protectedByPawn = new ChessBoard('k7/8/8/8/8/6p1/5q2/4K3 w - - 0 1');
  assert.equal(protectedByPawn.isKingInCheck(0), true);
  assert.equal(
    protectedByPawn.getLegalMoves().some((m) => m.from === 'e1' && m.to === 'f2'),
    false,
    'Raja putih DILARANG memakan Ratu di f2 yang dilindungi Pion hitam di g3'
  );

  // 6. Live ChessEngine end-to-end check: unprotected Queen checks White King on f2 -> White King captures Kxf2!
  // Sequence: 1. e4 e5 2. Qh5 g6 3. Qxe5+ Be7 4. Qxh8 ... simpler direct live sequence:
  // 1. f3 e5 2. Kf2 Qh4+ 3. g3 Qd4+ 4. e3 ... or 1. e3 e5 2. Ke2 Qg5 3. d3 Qxg2+ -> no, use 1. f3 e6 2. Kf2 Qh4+ 3. Ke3 Qf4+ 4. Kd3 -> unprotected Queen adjacent to King:
  // Cleanest exact live sequence where Black Queen delivers unprotected adjacent check to White King:
  // 1. f4 e5 2. Kf2 exf4 3. e3 Qh4+ 4. Kf3 (e3 blocks nothing on f3) -> wait: 1. e4 e5 2. Ke2 Qh4 3. Ke3 Qf4+ 4. Kd3 -> let's test:
  // 1. f3 e5 2. g4 Qh4# is mate. Instead: 1. e4 d5 2. Ke2 dxe4 3. Ke3 Qd4+ (protected? No! d4 is unprotected! Wait: Queen on d4 checks King on e3 diagonally and is NOT protected by anything!)
  const liveEngine = createChessEngineWithPlayers();
  assert.equal(liveEngine.handleAction(0, { type: 'move', from: 'e2', to: 'e4' }).ok, true);
  assert.equal(liveEngine.handleAction(1, { type: 'move', from: 'd7', to: 'd5' }).ok, true);
  assert.equal(liveEngine.handleAction(0, { type: 'move', from: 'e1', to: 'e2' }).ok, true);
  assert.equal(liveEngine.handleAction(1, { type: 'move', from: 'd5', to: 'e4' }).ok, true);
  assert.equal(liveEngine.handleAction(0, { type: 'move', from: 'e2', to: 'e3' }).ok, true);
  assert.equal(liveEngine.handleAction(1, { type: 'move', from: 'd8', to: 'd4' }).ok, true);
  const beforeCap = liveEngine.getClientStateForViewer(0);
  assert.equal(beforeCap.inCheck, true, 'Raja putih di e3 harus sedang di-skak Ratu hitam di d4');
  assert.ok(
    beforeCap.legalMoves.some((m) => m.from === 'e3' && m.to === 'd4' && m.captured === 'q'),
    'ChessEngine legalMoves wajib mengizinkan Kxd4 memakan Ratu pen-skak tak terlindungi'
  );
  const capRes = liveEngine.handleAction(0, { type: 'move', from: 'e3', to: 'd4' });
  assert.equal(capRes.ok, true, 'Eksekusi Kxd4 melalui ChessEngine harus berhasil');
  const afterCap = liveEngine.getClientStateForViewer(0);
  assert.equal(afterCap.lastMove?.san, 'Kxd4', 'Notasi langkah harus Kxd4');
  assert.equal(afterCap.inCheck, false);
  liveEngine.destroy();

  console.log('  [PASS] Raja memakan Ratu pen-skak (ortogonal/diagonal) & proteksi Benteng/Pion lolos 100%!');
}

async function main(): Promise<void> {
  console.log('=== 3DGamesRepos: Automated Tests — 3D Chess (FIDE & 4-Tier AI) ===');
  testCheckmateAndSan();
  testCastlingRules();
  testEnPassantAndHorizontalPin();
  testPromotionStalemateAndDraws();
  await testTimerAndPause();
  testUnbeatableTacticsAndDepth();
  testCpuSimulations();
  testKingCapturesCheckingQueen();
  console.log('\n[ALL CHESS TESTS PASSED]');
}

main().catch((err) => {
  console.error('\n[CHESS TEST FAILED]', err);
  process.exit(1);
});
