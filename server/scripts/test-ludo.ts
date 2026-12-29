import assert from 'node:assert/strict';
import {
  CpuDifficulty,
  LUDO_BASE_PROGRESS,
  LUDO_FINISH_PROGRESS,
  LUDO_GAME_ID,
  ResortAnnouncementInput,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { LudoEngine } from '../src/games/ludo/LudoEngine';
import { getLudoBotStrategy } from '../src/games/ludo/ai';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeSeats(
  configs: Array<{
    seatIndex: SeatIndex;
    nickname: string;
    isBot?: boolean;
    difficulty?: CpuDifficulty;
  }>
): SeatInfo[] {
  const bySeat = new Map(configs.map((c) => [c.seatIndex, c]));
  return ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
    const cfg = bySeat.get(seatIndex);
    if (!cfg) {
      return {
        seatIndex,
        playerId: null,
        nickname: null,
        isBot: false,
        botTakeover: false,
        connected: false,
        score: 0,
      };
    }
    return {
      seatIndex,
      playerId: cfg.isBot ? `bot-${seatIndex}` : `player-${seatIndex}`,
      nickname: cfg.nickname,
      isBot: Boolean(cfg.isBot),
      botTakeover: false,
      botDifficulty: cfg.difficulty,
      connected: true,
      score: 0,
    };
  });
}

function testExitBaseOnSixAndTripleSixForfeit(): void {
  console.log('\n[1/6] Menguji keluar markas angka 6, bonus lempar, & 3× angka 6 hangus...');
  const engine = new LudoEngine(
    'test-ludo-six',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
    },
    {
      instantMode: true,
      scriptedDice: [4, 6, 6, 6],
    }
  );

  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'Merah' },
      { seatIndex: 1, nickname: 'Hijau' },
    ])
  );
  engine.startGame();

  // Seat 0 lempar 4 saat semua pion di markas -> tidak ada langkah legal -> pindah ke Seat 1
  assert.equal(engine.handleAction(0, { type: 'roll' }).ok, true);
  let st = engine.getClientStateForViewer(0);
  assert.equal(st.currentTurn, 1, 'Lempar 4 di markas harus memindahkan giliran ke Seat 1');
  assert.equal(st.seats[0].pawns[0].progress, LUDO_BASE_PROGRESS);

  // Seat 1 lempar 6 pertama -> keluar markas & dapat bonus lempar lagi
  assert.equal(engine.handleAction(1, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(1);
  assert.equal(st.subPhase, 'await_move');
  assert.equal(st.legalMoves.length, 4, 'Semua 4 pion markas harus legal saat dapat 6');
  assert.equal(st.legalMoves[0].isExitBase, true);

  assert.equal(engine.handleAction(1, { type: 'move', pawnIndex: 0 }).ok, true);
  st = engine.getClientStateForViewer(1);
  assert.equal(st.seats[1].pawns[0].progress, 0, 'Pion 0 harus berada di progress 0');
  assert.equal(st.seats[1].pawns[0].trackIndex, 13, 'Track start Hijau harus indeks 13');
  assert.equal(st.currentTurn, 1, 'Angka 6 harus memberi bonus lempar dadu lagi');
  assert.equal(st.subPhase, 'await_roll');
  assert.equal(st.consecutiveSixes, 1);

  // Seat 1 lempar 6 kedua -> maju 6 langkah & masih dapat bonus
  assert.equal(engine.handleAction(1, { type: 'roll' }).ok, true);
  assert.equal(engine.handleAction(1, { type: 'move', pawnIndex: 0 }).ok, true);
  st = engine.getClientStateForViewer(1);
  assert.equal(st.seats[1].pawns[0].progress, 6);
  assert.equal(st.currentTurn, 1);
  assert.equal(st.consecutiveSixes, 2);

  // Seat 1 lempar 6 ketiga berturut-turut -> giliran HANGUS, langsung pindah ke Seat 0!
  assert.equal(engine.handleAction(1, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.currentTurn, 0, '6 ketiga berturut-turut harus menghanguskan giliran ke Seat 0');
  assert.equal(st.subPhase, 'await_roll');
  assert.equal(st.consecutiveSixes, 0);

  engine.destroy();
  console.log('  [PASS] Aturan angka 6 keluar markas, bonus lempar, & 3× angka 6 hangus lolos!');
}

function testSafeZoneProtection(): void {
  console.log('\n[2/6] Menguji perlindungan Safe Zone (Petak Bintang)...');
  const engine = new LudoEngine(
    'test-ludo-safe',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
    },
    {
      instantMode: true,
      scriptedDice: [3],
    }
  );

  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'Merah' },
      { seatIndex: 1, nickname: 'Hijau' },
    ])
  );
  engine.startGame();

  // Seat 1 (start=13) taruh di progress 8 -> trackIndex = (13 + 8) % 52 = 21 (Bintang Safe Zone!)
  engine.setPawnProgressForTest(1, 0, 8);
  // Seat 0 (start=0) taruh di progress 18 -> lempar 3 -> trackIndex = 21 (Bintang Safe Zone!)
  engine.setPawnProgressForTest(0, 0, 18);

  assert.equal(engine.handleAction(0, { type: 'roll' }).ok, true);
  let st = engine.getClientStateForViewer(0);
  assert.equal(st.legalMoves[0].toTrackIndex, 21);
  assert.equal(st.legalMoves[0].landsOnSafe, true);
  assert.equal(st.legalMoves[0].captures.length, 0, 'Pion di Safe Zone tidak boleh ditendang');

  assert.equal(engine.handleAction(0, { type: 'move', pawnIndex: 0 }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.seats[0].pawns[0].trackIndex, 21);
  assert.equal(st.seats[1].pawns[0].trackIndex, 21, 'Pion Hijau harus tetap aman di Safe Zone 21');
  assert.equal(st.seats[0].kicksCount, 0);
  assert.equal(st.currentTurn, 1, 'Tidak ada bonus giliran saat tidak menendang di non-6');

  engine.destroy();
  console.log('  [PASS] Perlindungan Safe Zone (petak bintang) terverifikasi!');
}

function testKickOpponentAndBonusTurn(): void {
  console.log('\n[3/6] Menguji tendang pion lawan di petak non-safe & bonus giliran...');
  const engine = new LudoEngine(
    'test-ludo-kick',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
    },
    {
      instantMode: true,
      scriptedDice: [2],
    }
  );

  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'Merah' },
      { seatIndex: 1, nickname: 'Hijau' },
    ])
  );
  engine.startGame();

  // Seat 1 taruh di trackIndex 15 (progress = 2, bukan Safe Zone!)
  engine.setPawnProgressForTest(1, 0, 2);
  // Seat 0 taruh di trackIndex 13 (progress = 13) -> lempar 2 -> mendarat di trackIndex 15!
  engine.setPawnProgressForTest(0, 0, 13);

  assert.equal(engine.handleAction(0, { type: 'roll' }).ok, true);
  let st = engine.getClientStateForViewer(0);
  assert.equal(st.legalMoves[0].captures.length, 1, 'Harus mendeteksi 1 pion lawan untuk ditendang');

  assert.equal(engine.handleAction(0, { type: 'move', pawnIndex: 0 }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.seats[1].pawns[0].progress, LUDO_BASE_PROGRESS, 'Pion lawan harus balik ke markas (-1)');
  assert.equal(st.seats[0].kicksCount, 1, 'kicksCount Seat 0 harus 1');
  assert.equal(st.currentTurn, 0, 'Pemain yang menendang harus mendapat bonus giliran lempar dadu!');
  assert.equal(st.subPhase, 'await_roll');
  assert.equal(st.lastMove?.grantedBonusTurn, true);

  engine.destroy();
  console.log('  [PASS] Tendang pion lawan balik markas + bonus giliran lolos!');
}

function testExactFinishAndLiveTickerBroadcast(): void {
  console.log('\n[4/6] Menguji angka pas Finish (Home Stretch) & broadcast Live Atrium Ticker...');
  const announcements: ResortAnnouncementInput[] = [];
  const engine = new LudoEngine(
    'test-ludo-finish',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
      onResortAnnouncement: (a) => announcements.push(a),
    },
    {
      instantMode: true,
      scriptedDice: [4, 1, 3],
    }
  );

  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'JuaraMerah' },
      { seatIndex: 1, nickname: 'Hijau' },
    ])
  );
  engine.startGame();

  // Seat 0: 3 pion sudah Finish (56), pion terakhir di progress 53 (wajib angka pas 3!)
  engine.setPawnProgressForTest(0, 0, LUDO_FINISH_PROGRESS);
  engine.setPawnProgressForTest(0, 1, LUDO_FINISH_PROGRESS);
  engine.setPawnProgressForTest(0, 2, LUDO_FINISH_PROGRESS);
  engine.setPawnProgressForTest(0, 3, 53);

  // Lempar 4 -> 53 + 4 = 57 > 56 -> tidak sah -> giliran pindah ke Seat 1!
  assert.equal(engine.handleAction(0, { type: 'roll' }).ok, true);
  let st = engine.getClientStateForViewer(0);
  assert.equal(st.seats[0].pawns[3].progress, 53, 'Angka melebihi Finish tidak boleh menggerakkan pion');
  assert.equal(st.currentTurn, 1, 'Giliran harus berpindah karena overshoot Finish');

  // Seat 1 lempar 1 (semua di markas) -> balik ke Seat 0
  assert.equal(engine.handleAction(1, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.currentTurn, 0);

  // Seat 0 lempar angka pas 3 -> 53 + 3 = 56 (FINISH & MENANG!)
  assert.equal(engine.handleAction(0, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.legalMoves.length, 1);
  assert.equal(st.legalMoves[0].isFinish, true);
  assert.equal(engine.handleAction(0, { type: 'move', pawnIndex: 3 }).ok, true);

  st = engine.getClientStateForViewer(0);
  assert.equal(st.phase, 'round_end', 'Phase harus round_end setelah 4/4 pion Finish');
  assert.equal(st.roundSummary?.winnerSeat, 0);
  assert.equal(st.roundSummary?.winnerName, 'JuaraMerah');
  assert.equal(st.seats[0].finishedCount, 4);
  assert.equal(st.seats[0].score, 1);
  assert.equal(announcements.length, 1, 'Harus broadcast kemenangan ke Live Atrium Ticker');
  assert.equal(announcements[0].gameId, LUDO_GAME_ID);
  assert.equal(announcements[0].winnerName, 'JuaraMerah');

  engine.destroy();
  console.log('  [PASS] Angka pas Finish, kemenangan 4/4 pion, & broadcast Ticker lolos!');
}

function testAiTiersDecisionLogic(): void {
  console.log('\n[5/6] Menguji prioritas keputusan 4-Tier CPU AI (Easy, Medium, Hard, Unbeatable)...');
  const rng = createSeededRng(42);

  // Kasus A: Hard harus memilih Finish > Tendang > Safe Zone > Keluar Markas
  const hardAi = getLudoBotStrategy('hard');
  const hardPick = hardAi.chooseMove({
    seatIndex: 0,
    diceValue: 6,
    consecutiveSixes: 1,
    activeSeats: [0, 1],
    rng,
    allPawns: [
      { seatIndex: 0, pawnIndex: 0, progress: 50, trackIndex: 50 },
      { seatIndex: 0, pawnIndex: 1, progress: 10, trackIndex: 10 },
      { seatIndex: 0, pawnIndex: 2, progress: -1, trackIndex: null },
      { seatIndex: 1, pawnIndex: 0, progress: 3, trackIndex: 16 },
    ],
    legalMoves: [
      {
        pawnIndex: 2,
        fromProgress: -1,
        toProgress: 0,
        fromTrackIndex: null,
        toTrackIndex: 0,
        isExitBase: true,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: true,
        captures: [],
      },
      {
        pawnIndex: 1,
        fromProgress: 10,
        toProgress: 16,
        fromTrackIndex: 10,
        toTrackIndex: 16,
        isExitBase: false,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: false,
        captures: [{ seatIndex: 1, pawnIndex: 0 }],
      },
      {
        pawnIndex: 0,
        fromProgress: 50,
        toProgress: 56,
        fromTrackIndex: 50,
        toTrackIndex: null,
        isExitBase: false,
        isEnteringHome: true,
        isFinish: true,
        landsOnSafe: true,
        captures: [],
      },
    ],
  });
  assert.equal(hardPick.pawnIndex, 0, 'Hard AI harus memprioritaskan Finish di atas Tendang/Keluar Markas');

  // Kasus B: Unbeatable memilih kabur/Safe Zone untuk pion ber-progress tinggi yang sedang diincar lawan
  const unbeatableAi = getLudoBotStrategy('unbeatable');
  const unbeatablePick = unbeatableAi.chooseMove({
    seatIndex: 0,
    diceValue: 3,
    consecutiveSixes: 0,
    activeSeats: [0, 1],
    rng,
    allPawns: [
      { seatIndex: 0, pawnIndex: 0, progress: 44, trackIndex: 44 }, // Diincar ketat oleh lawan di 41 & 42!
      { seatIndex: 0, pawnIndex: 1, progress: 4, trackIndex: 4 },   // Aman tanpa ancaman
      { seatIndex: 1, pawnIndex: 0, progress: 28, trackIndex: 41 },
      { seatIndex: 1, pawnIndex: 1, progress: 29, trackIndex: 42 },
    ],
    legalMoves: [
      {
        pawnIndex: 0,
        fromProgress: 44,
        toProgress: 47, // Bintang Safe Zone (indeks 47)!
        fromTrackIndex: 44,
        toTrackIndex: 47,
        isExitBase: false,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: true,
        captures: [],
      },
      {
        pawnIndex: 1,
        fromProgress: 4,
        toProgress: 7,
        fromTrackIndex: 4,
        toTrackIndex: 7,
        isExitBase: false,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: false,
        captures: [],
      },
    ],
  });
  assert.equal(
    unbeatablePick.pawnIndex,
    0,
    'Unbeatable AI harus menyelamatkan pion progress 44 ke Safe Zone 47 dari ancaman dadu lawan'
  );

  // Kasus C: Medium memprioritaskan keluar markas saat dapat 6
  const mediumAi = getLudoBotStrategy('medium');
  const mediumPick = mediumAi.chooseMove({
    seatIndex: 0,
    diceValue: 6,
    consecutiveSixes: 1,
    activeSeats: [0, 1],
    rng,
    allPawns: [
      { seatIndex: 0, pawnIndex: 0, progress: 20, trackIndex: 20 },
      { seatIndex: 0, pawnIndex: 1, progress: -1, trackIndex: null },
    ],
    legalMoves: [
      {
        pawnIndex: 0,
        fromProgress: 20,
        toProgress: 26,
        fromTrackIndex: 20,
        toTrackIndex: 26,
        isExitBase: false,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: true,
        captures: [],
      },
      {
        pawnIndex: 1,
        fromProgress: -1,
        toProgress: 0,
        fromTrackIndex: null,
        toTrackIndex: 0,
        isExitBase: true,
        isEnteringHome: false,
        isFinish: false,
        landsOnSafe: true,
        captures: [],
      },
    ],
  });
  assert.equal(mediumPick.pawnIndex, 1, 'Medium AI harus memprioritaskan keluar markas saat dapat 6');

  console.log('  [PASS] Logika 4-Tier CPU AI (Easy, Medium, Hard, Unbeatable) terverifikasi!');
}

function testFullCpuMatchSimulation(): void {
  console.log('\n[6/6] Menjalankan simulasi 24 pertandingan penuh 4-CPU (Easy vs Medium vs Hard vs Unbeatable)...');
  const winCounts: Record<CpuDifficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
    unbeatable: 0,
  };
  let totalTurnsSum = 0;

  const GAMES = 24;
  for (let g = 0; g < GAMES; g++) {
    const rng = createSeededRng(1000 + g * 97);
    const engine = new LudoEngine(
      `sim-ludo-${g}`,
      {
        onStateChange: () => {},
        onSystemMessage: () => {},
      },
      { instantMode: true, rng }
    );

    const diffs: CpuDifficulty[] = ['easy', 'medium', 'hard', 'unbeatable'];
    // Rotasi kursi tiap pertandingan agar adil dari sisi giliran pertama
    const rotated = diffs.map((_, i) => diffs[(i + g) % 4]);

    engine.syncSeats(
      makeSeats([
        { seatIndex: 0, nickname: `CPU-${rotated[0]}`, isBot: true, difficulty: rotated[0] },
        { seatIndex: 1, nickname: `CPU-${rotated[1]}`, isBot: true, difficulty: rotated[1] },
        { seatIndex: 2, nickname: `CPU-${rotated[2]}`, isBot: true, difficulty: rotated[2] },
        { seatIndex: 3, nickname: `CPU-${rotated[3]}`, isBot: true, difficulty: rotated[3] },
      ])
    );

    engine.startGame();
    const st = engine.getClientStateForViewer(null);
    assert.equal(st.phase, 'round_end', `Pertandingan simulasi #${g + 1} harus selesai bersih`);
    assert.ok(st.roundSummary, 'roundSummary harus terisi');
    const winnerSeat = st.roundSummary.winnerSeat;
    assert.equal(
      st.seats[winnerSeat].finishedCount,
      4,
      'Pemenang harus memiliki 4/4 pion Finish'
    );
    const winnerDiff = rotated[winnerSeat];
    winCounts[winnerDiff] += 1;
    totalTurnsSum += st.turnCount;

    engine.destroy();
  }

  console.log(
    `  [SIMULASI] ${GAMES} pertandingan selesai! Rata-rata ${Math.round(totalTurnsSum / GAMES)} lemparan/game`
  );
  console.log(
    `  [WIN COUNT] Easy: ${winCounts.easy} | Medium: ${winCounts.medium} | Hard: ${winCounts.hard} | Unbeatable: ${winCounts.unbeatable}`
  );
  assert.ok(
    winCounts.unbeatable + winCounts.hard >= winCounts.easy,
    'Kombinasi Hard + Unbeatable harus setidaknya menandingi/mengungguli Easy'
  );
  console.log('  [PASS] Simulasi pertandingan CPU 4-tier lolos tanpa deadlock!');
}

function main(): void {
  console.log('======================================================');
  console.log('   3D LUDO — AUTOMATED RULES & 4-TIER CPU AI TESTS    ');
  console.log('======================================================');
  testExitBaseOnSixAndTripleSixForfeit();
  testSafeZoneProtection();
  testKickOpponentAndBonusTurn();
  testExactFinishAndLiveTickerBroadcast();
  testAiTiersDecisionLogic();
  testFullCpuMatchSimulation();
  console.log('\n✅ SEMUA 6/6 TEST SUITE 3D LUDO LOLOS 100%!\n');
}

main();
