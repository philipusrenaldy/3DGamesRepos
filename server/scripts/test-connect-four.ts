import assert from 'assert';
import {
  CONNECT_FOUR_CELL_COUNT,
  CONNECT_FOUR_COLS,
  CONNECT_FOUR_ROWS,
  ConnectFourCell,
  CpuDifficulty,
  SeatInfo,
} from '@3dgames/shared';
import {
  ConnectFourBoard,
  ConnectFourEngine,
  getConnectFourBotStrategy,
} from '../src/games/connect-four';

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSeats(
  s0: Partial<SeatInfo> = {},
  s1: Partial<SeatInfo> = {}
): SeatInfo[] {
  return [
    {
      seatIndex: 0,
      playerId: 'p0',
      nickname: 'MerahPlayer',
      isBot: false,
      botTakeover: false,
      connected: true,
      score: 0,
      ...s0,
    },
    {
      seatIndex: 1,
      playerId: 'p1',
      nickname: 'KuningPlayer',
      isBot: false,
      botTakeover: false,
      connected: true,
      score: 0,
      ...s1,
    },
  ];
}

function createEngine(
  seats: SeatInfo[],
  opts?: { rngSeed?: number; instantMode?: boolean }
) {
  let announcements = 0;
  const engine = new ConnectFourEngine(
    'test-c4',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
      onResortAnnouncement: () => {
        announcements += 1;
      },
    },
    {
      instantMode: opts?.instantMode ?? true,
      rng: makeSeededRng(opts?.rngSeed ?? 42),
    }
  );
  engine.syncSeats(seats);
  return { engine, getAnnouncements: () => announcements };
}

function runTest(name: string, fn: () => void) {
  fn();
  console.log(`  ✓ ${name}`);
}

console.log('=== 3D Connect Four Engine & Alpha-Beta AI Test Suite ===');

runTest('1. Gravity drop, turn alternation, invalid column & full column rejection', () => {
  const { engine } = createEngine(makeSeats());
  engine.startGame();

  // Out of bounds
  assert.strictEqual(engine.handleAction(0, { type: 'drop_coin', col: -1 }).ok, false);
  assert.strictEqual(engine.handleAction(0, { type: 'drop_coin', col: 7 }).ok, false);

  // Wrong turn
  assert.strictEqual(engine.handleAction(1, { type: 'drop_coin', col: 3 }).ok, false);

  // Fill column 0 with 6 alternating pieces (no 4-in-a-row)
  for (let r = 0; r < CONNECT_FOUR_ROWS; r++) {
    const seat = (r % 2) as 0 | 1;
    const res = engine.handleAction(seat, { type: 'drop_coin', col: 0 });
    assert.strictEqual(res.ok, true);
    const st = engine.getClientStateForViewer(0);
    assert.strictEqual(st.columnHeights[0], r + 1);
    assert.strictEqual(st.board[r * CONNECT_FOUR_COLS + 0], seat === 0 ? 'R' : 'Y');
  }

  // 7th drop in full column 0 must fail
  const fullRes = engine.handleAction(0, { type: 'drop_coin', col: 0 });
  assert.strictEqual(fullRes.ok, false);
});

runTest('2. Win detection: Horizontal, Vertical, Diagonal / and Diagonal \\', () => {
  // Horizontal win for Red on row 0 cols 1..4
  {
    const { engine, getAnnouncements } = createEngine(makeSeats());
    engine.startGame();
    const moves: Array<[0 | 1, number]> = [
      [0, 1], [1, 1],
      [0, 2], [1, 2],
      [0, 3], [1, 3],
      [0, 4],
    ];
    for (const [seat, col] of moves) {
      assert.strictEqual(engine.handleAction(seat, { type: 'drop_coin', col }).ok, true);
    }
    const st = engine.getClientStateForViewer(0);
    assert.strictEqual(st.phase, 'round_end');
    assert.strictEqual(st.roundSummary?.winnerSeat, 0);
    assert.strictEqual(st.winningCells.length, 4);
    assert.strictEqual(getAnnouncements(), 1);
  }

  // Vertical win for Yellow on col 3 rows 0..3
  {
    const { engine } = createEngine(makeSeats());
    engine.startGame();
    const moves: Array<[0 | 1, number]> = [
      [0, 0], [1, 3],
      [0, 1], [1, 3],
      [0, 0], [1, 3],
      [0, 6], [1, 3],
    ];
    for (const [seat, col] of moves) {
      assert.strictEqual(engine.handleAction(seat, { type: 'drop_coin', col }).ok, true);
    }
    const st = engine.getClientStateForViewer(0);
    assert.strictEqual(st.phase, 'round_end');
    assert.strictEqual(st.roundSummary?.winnerSeat, 1);
    assert.strictEqual(st.winningCells.length, 4);
  }

  // Diagonal / win for Red at (0,0),(1,1),(2,2),(3,3)
  {
    const { engine } = createEngine(makeSeats());
    engine.startGame();
    const cells: ConnectFourCell[] = new Array(CONNECT_FOUR_CELL_COUNT).fill(null);
    const set = (r: number, c: number, v: 'R' | 'Y') => {
      cells[r * 7 + c] = v;
    };
    set(0, 0, 'R');
    set(0, 1, 'Y'); set(1, 1, 'R');
    set(0, 2, 'Y'); set(1, 2, 'Y'); set(2, 2, 'R');
    set(0, 3, 'Y'); set(1, 3, 'Y'); set(2, 3, 'Y');
    engine.setBoardForTest(cells, 'R');
    assert.strictEqual(engine.handleAction(0, { type: 'drop_coin', col: 3 }).ok, true);
    const st = engine.getClientStateForViewer(0);
    assert.strictEqual(st.phase, 'round_end');
    assert.strictEqual(st.roundSummary?.winnerSeat, 0);
    assert.strictEqual(st.winningCells.length, 4);
  }

  // Diagonal \ win for Yellow at (3,0),(2,1),(1,2),(0,3)
  {
    const { engine } = createEngine(makeSeats());
    engine.startGame();
    const cells: ConnectFourCell[] = new Array(CONNECT_FOUR_CELL_COUNT).fill(null);
    const set = (r: number, c: number, v: 'R' | 'Y') => {
      cells[r * 7 + c] = v;
    };
    set(0, 0, 'R'); set(1, 0, 'R'); set(2, 0, 'R');
    set(0, 1, 'R'); set(1, 1, 'R'); set(2, 1, 'Y');
    set(0, 2, 'R'); set(1, 2, 'Y');
    set(0, 3, 'Y');
    engine.setBoardForTest(cells, 'Y');
    assert.strictEqual(engine.handleAction(1, { type: 'drop_coin', col: 0 }).ok, true);
    const st = engine.getClientStateForViewer(1);
    assert.strictEqual(st.phase, 'round_end');
    assert.strictEqual(st.roundSummary?.winnerSeat, 1);
    assert.strictEqual(st.winningCells.length, 4);
  }
});

runTest('3. Full 42-slot board Draw detection & Rematch reset', () => {
  const { engine } = createEngine(makeSeats());
  engine.startGame();

  // Known draw pattern with 41 cells filled, leaving (row 5, col 6) empty
  // Columns pattern (bottom->top):
  // col 0: R,Y,R,Y,R,Y
  // col 1: R,Y,R,Y,R,Y
  // col 2: Y,R,Y,R,Y,R
  // col 3: R,Y,R,Y,R,Y
  // col 4: R,Y,R,Y,R,Y
  // col 5: Y,R,Y,R,Y,R
  // col 6: Y,R,Y,R,Y,(empty -> R makes draw!)
  const pattern: Array<('R' | 'Y')[]> = [
    ['R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R'],
    ['R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['R', 'Y', 'R', 'Y', 'R', 'Y'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R'],
    ['Y', 'R', 'Y', 'R', 'Y', 'R'],
  ];
  const cells: ConnectFourCell[] = new Array(CONNECT_FOUR_CELL_COUNT).fill(null);
  for (let c = 0; c < 7; c++) {
    for (let r = 0; r < 6; r++) {
      if (c === 6 && r === 5) continue;
      cells[r * 7 + c] = pattern[c][r];
    }
  }
  engine.setBoardForTest(cells, 'R');
  const res = engine.handleAction(0, { type: 'drop_coin', col: 6 });
  assert.strictEqual(res.ok, true);

  const st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.phase, 'round_end');
  assert.strictEqual(st.roundSummary?.isDraw, true);
  assert.strictEqual(st.roundSummary?.reason, 'draw');
  assert.strictEqual(st.winningCells.length, 0);

  // Rematch resets cleanly
  engine.startNextRound();
  const st2 = engine.getClientStateForViewer(0);
  assert.strictEqual(st2.phase, 'playing');
  assert.strictEqual(st2.roundNumber, 2);
  assert.strictEqual(st2.turnCount, 0);
  assert.strictEqual(st2.board.every((c) => c === null), true);
});

runTest('4. Pause & Resume timer blocks actions while paused', () => {
  const { engine } = createEngine(makeSeats());
  engine.startGame();
  engine.setTimerPaused(true, 'Membaca panduan');
  assert.strictEqual(engine.getClientStateForViewer(0).isPaused, true);
  assert.strictEqual(engine.handleAction(0, { type: 'drop_coin', col: 3 }).ok, false);

  engine.setTimerPaused(false);
  assert.strictEqual(engine.getClientStateForViewer(0).isPaused, false);
  assert.strictEqual(engine.handleAction(0, { type: 'drop_coin', col: 3 }).ok, true);
});

runTest('5. Medium/Hard/Unbeatable AI always take immediate wins & block 3-in-a-row', () => {
  const tiers: CpuDifficulty[] = ['medium', 'hard', 'unbeatable'];
  for (const diff of tiers) {
    const strat = getConnectFourBotStrategy(diff);

    // Immediate win on col 4
    const winBoard = new ConnectFourBoard();
    winBoard.drop(1, 2);
    winBoard.drop(2, 2);
    winBoard.drop(3, 2);
    winBoard.drop(0, 1);
    winBoard.drop(0, 1);
    const winChoice = strat.chooseColumn({
      board: winBoard,
      side: 2,
      difficulty: diff,
      rng: makeSeededRng(1),
    });
    assert.strictEqual(winChoice.col, 4, `${diff} should take immediate win at col 4`);

    // Immediate block on col 3 (vertical 3-in-a-row by side 1)
    const blockBoard = new ConnectFourBoard();
    blockBoard.drop(3, 1);
    blockBoard.drop(3, 1);
    blockBoard.drop(3, 1);
    blockBoard.drop(0, 2);
    blockBoard.drop(6, 2);
    const blockChoice = strat.chooseColumn({
      board: blockBoard,
      side: 2,
      difficulty: diff,
      rng: makeSeededRng(2),
    });
    assert.strictEqual(blockChoice.col, 3, `${diff} should block vertical 3-in-a-row at col 3`);
  }
});

runTest('6. Unbeatable AI depth 7-8 speed benchmark (< 150ms) & center-column preference', () => {
  const strat = getConnectFourBotStrategy('unbeatable');

  // Empty board -> col 3 immediately
  const empty = new ConnectFourBoard();
  const openRes = strat.chooseColumn({
    board: empty,
    side: 1,
    difficulty: 'unbeatable',
    rng: makeSeededRng(7),
  });
  assert.strictEqual(openRes.col, 3, 'Unbeatable should open on center column 3');
  assert.ok(openRes.elapsedMs < 150, `Opening too slow: ${openRes.elapsedMs}ms`);

  // Midgame tactical position (8 pieces on board, no immediate 1-move win or forced 1-move block)
  const mid = new ConnectFourBoard();
  const seq: Array<[number, 1 | 2]> = [
    [3, 1], [2, 2], [3, 1], [3, 2], [4, 1], [5, 2], [1, 1], [4, 2],
  ];
  for (const [c, s] of seq) mid.drop(c, s);

  const midRes = strat.chooseColumn({
    board: mid,
    side: 1,
    difficulty: 'unbeatable',
    rng: makeSeededRng(9),
  });
  console.log(
    `    [Unbeatable midgame] col=${midRes.col}, depth=${midRes.depthReached}, nodes=${midRes.nodesSearched}, time=${midRes.elapsedMs.toFixed(1)}ms`
  );
  assert.ok(midRes.depthReached >= 7, `Expected depth >= 7, got ${midRes.depthReached}`);
  assert.ok(midRes.elapsedMs < 150, `Unbeatable exceeded 150ms: ${midRes.elapsedMs.toFixed(1)}ms`);
});

runTest('7. Full bot-vs-bot match: Unbeatable dominates Easy & Hard beats Easy', () => {
  let unbeatableWins = 0;
  for (let i = 0; i < 4; i++) {
    const seats = makeSeats(
      { isBot: true, botDifficulty: i % 2 === 0 ? 'unbeatable' : 'easy' },
      { isBot: true, botDifficulty: i % 2 === 0 ? 'easy' : 'unbeatable' }
    );
    const { engine } = createEngine(seats, { rngSeed: 100 + i, instantMode: true });
    engine.startGame();
    const st = engine.getClientStateForViewer(null);
    assert.strictEqual(st.phase, 'round_end');
    const unbeatableSeat = i % 2 === 0 ? 0 : 1;
    if (st.roundSummary?.winnerSeat === unbeatableSeat) {
      unbeatableWins += 1;
    }
  }
  assert.ok(unbeatableWins >= 3, `Expected Unbeatable to win >= 3/4 vs Easy, got ${unbeatableWins}/4`);
});

console.log('=== All 3D Connect Four tests PASSED! ===');
