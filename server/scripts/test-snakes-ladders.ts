import assert from 'assert';
import {
  EngineCallbacks,
  getRoomForGame,
  isBigSnakePortal,
  ResortAnnouncementInput,
  SeatIndex,
  SeatInfo,
  simulateSnakesRoll,
  SNAKES_INITIAL_REROLL_CARDS,
  SNAKES_LADDERS_ALL_PORTALS,
  SNAKES_LADDERS_GAME_ID,
  SNAKES_LADDERS_LADDERS,
  SNAKES_LADDERS_SNAKES,
  SNAKES_MAX_BONUS_ROLLS,
  SNAKES_MAX_SQUARE,
  snakesGridToSquare,
  snakesSquareToGrid,
} from '@3dgames/shared';
import {
  computeRerollExpectedTurns,
  computeRerollExpectedValue,
  easySnakesStrategy,
  evaluateOutcomeExpectedTurns,
  evaluateRollOutcomeValue,
  hardSnakesStrategy,
  mediumSnakesStrategy,
  unbeatableSnakesStrategy,
} from '../src/games/snakes-ladders/ai';
import { SnakesLaddersEngine } from '../src/games/snakes-ladders/SnakesLaddersEngine';

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeCallbacks(announcements?: ResortAnnouncementInput[]): EngineCallbacks {
  return {
    onStateChange: () => {},
    onSystemMessage: () => {},
    onResortAnnouncement: (ev) => {
      announcements?.push(ev);
    },
  };
}

function makeSeats(
  configs: Array<{
    seatIndex: SeatIndex;
    nickname: string;
    isBot?: boolean;
    botDifficulty?: 'easy' | 'medium' | 'hard' | 'unbeatable';
  }>
): SeatInfo[] {
  return ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
    const found = configs.find((c) => c.seatIndex === seatIndex);
    if (!found) {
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
      playerId: found.isBot ? `bot:${seatIndex}` : `p:${seatIndex}`,
      nickname: found.nickname,
      isBot: Boolean(found.isBot),
      botDifficulty: found.botDifficulty,
      botTakeover: false,
      connected: true,
      score: 0,
    };
  });
}

function testBoustrophedonPath(): void {
  // Titik kunci jalur zig-zag 1..100
  assert.deepStrictEqual(snakesSquareToGrid(1), [9, 0], 'Petak 1 harus di kiri bawah (9,0)');
  assert.deepStrictEqual(snakesSquareToGrid(10), [9, 9], 'Petak 10 harus di kanan bawah (9,9)');
  assert.deepStrictEqual(snakesSquareToGrid(11), [8, 9], 'Petak 11 harus naik tepat di atas 10 (8,9)');
  assert.deepStrictEqual(snakesSquareToGrid(20), [8, 0], 'Petak 20 harus di kiri baris 8 (8,0)');
  assert.deepStrictEqual(snakesSquareToGrid(21), [7, 0], 'Petak 21 harus naik tepat di atas 20 (7,0)');
  assert.deepStrictEqual(snakesSquareToGrid(91), [0, 9], 'Petak 91 harus di kanan atas (0,9)');
  assert.deepStrictEqual(snakesSquareToGrid(100), [0, 0], 'Petak 100 harus di kiri atas (0,0)');

  // Verifikasi bijeksi penuh & jarak Manhattan === 1 antar setiap petak berurutan 1..100
  const visited = new Set<string>();
  for (let sq = 1; sq <= 100; sq += 1) {
    const [r, c] = snakesSquareToGrid(sq);
    assert.strictEqual(snakesGridToSquare(r, c), sq, `Bijeksi gagal di petak ${sq}`);
    const key = `${r},${c}`;
    assert.ok(!visited.has(key), `Koordinat duplikat di petak ${sq}`);
    visited.add(key);

    if (sq < 100) {
      const [nr, nc] = snakesSquareToGrid(sq + 1);
      const manhattan = Math.abs(nr - r) + Math.abs(nc - c);
      assert.strictEqual(
        manhattan,
        1,
        `Petak ${sq} -> ${sq + 1} harus bertetangga (Manhattan = 1), dapat ${manhattan}`
      );
    }
  }
  assert.strictEqual(visited.size, 100, 'Harus tepat 100 petak unik');
  assert.strictEqual(getRoomForGame(SNAKES_LADDERS_GAME_ID), 'board_games_room');
  console.log('✓ Test 1: Jalur zig-zag (boustrophedon) 1–100 & pemetaan Board Games Room lolos');
}

function testPortalIntegrity(): void {
  const endpoints = new Set<number>();
  assert.strictEqual(SNAKES_LADDERS_LADDERS.length, 8, 'Harus ada 8 tangga');
  assert.strictEqual(SNAKES_LADDERS_SNAKES.length, 8, 'Harus ada 8 ular');

  for (const p of SNAKES_LADDERS_ALL_PORTALS) {
    assert.ok(p.from > 1 && p.from < 100, `Portal ${p.id} from harus di 2..99`);
    assert.ok(p.to > 1 && p.to < 100, `Portal ${p.id} to harus di 2..99`);
    assert.ok(!endpoints.has(p.from), `Endpoint ganda di petak ${p.from}`);
    assert.ok(!endpoints.has(p.to), `Endpoint ganda di petak ${p.to}`);
    endpoints.add(p.from);
    endpoints.add(p.to);

    if (p.type === 'ladder') {
      assert.ok(p.to > p.from, `Tangga ${p.id} harus naik`);
    } else {
      assert.ok(p.to < p.from, `Ular ${p.id} harus turun`);
    }
  }
  console.log('✓ Test 2: Integritas 8 Tangga & 8 Ular (32 endpoint unik) lolos');
}

function testLadderSnakeAndBounce(): void {
  // 1. Naik tangga: 0 + 4 -> 4 -> L1 (4 -> 25)
  const climb = simulateSnakesRoll(0, 4);
  assert.deepStrictEqual(climb.pathSteps, [1, 2, 3, 4]);
  assert.strictEqual(climb.landingSquare, 4);
  assert.strictEqual(climb.portal?.type, 'ladder');
  assert.strictEqual(climb.finalSquare, 25);

  // 2. Turun ular besar: 84 + 3 -> 87 -> S6 (87 -> 36)
  const slide = simulateSnakesRoll(84, 3);
  assert.deepStrictEqual(slide.pathSteps, [85, 86, 87]);
  assert.strictEqual(slide.landingSquare, 87);
  assert.strictEqual(slide.portal?.type, 'snake');
  assert.ok(isBigSnakePortal(slide.portal), '87->36 harus terklasifikasi ular besar');
  assert.strictEqual(slide.finalSquare, 36);

  // 3. Pantulan >100 mendarat aman: 98 + 5 -> [99, 100, 99, 98, 97] -> 97
  const bounceSafe = simulateSnakesRoll(98, 5);
  assert.strictEqual(bounceSafe.bounced, true);
  assert.deepStrictEqual(bounceSafe.pathSteps, [99, 100, 99, 98, 97]);
  assert.strictEqual(bounceSafe.landingSquare, 97);
  assert.strictEqual(bounceSafe.portal, null);
  assert.strictEqual(bounceSafe.finalSquare, 97);

  // 4. Pantulan >100 mendarat tepat di kepala ular 98 -> meluncur ke 65!
  const bounceSnake = simulateSnakesRoll(97, 5);
  assert.strictEqual(bounceSnake.bounced, true);
  assert.deepStrictEqual(bounceSnake.pathSteps, [98, 99, 100, 99, 98]);
  assert.strictEqual(bounceSnake.landingSquare, 98);
  assert.strictEqual(bounceSnake.portal?.id, 'S8');
  assert.strictEqual(bounceSnake.finalSquare, 65);

  // 5. Mendarat pas di 100: 96 + 4 -> menang!
  const exactWin = simulateSnakesRoll(96, 4);
  assert.strictEqual(exactWin.bounced, false);
  assert.deepStrictEqual(exactWin.pathSteps, [97, 98, 99, 100]);
  assert.strictEqual(exactWin.finalSquare, 100);

  console.log('✓ Test 3: Naik tangga, turun ular, dan pantulan mundur >100 lolos');
}

function testEngineBonusRollsRerollAndTicker(): void {
  const announcements: ResortAnnouncementInput[] = [];
  const engine = new SnakesLaddersEngine('snakes-test-1', makeCallbacks(announcements), {
    instantMode: true,
    scriptedDice: [
      // Giliran Seat 0: coba 3x angka 6 beruntun (bonus maks 2x -> lemparan ke-3 selesai)
      6, // roll 1 -> 6 (confirm) -> bonus #1
      6, // roll 2 -> 12 (confirm) -> bonus #2
      6, // roll 3 -> 18 (confirm) -> sudah 2x bonus, giliran pindah ke Seat 2!
      // Giliran Seat 2: pakai Kartu Reroll untuk hindari ular 17->7 (set posisi ke 15 dulu)
      2, // roll awal 2 -> 17 (kepala ular 17->7!)
      5, // hasil reroll 5 -> 20 -> Tangga L3 (20->38)!
      // Giliran Seat 0 (set ke 96): lempar 4 -> langsung menang 100 + broadcast ticker!
      4,
    ],
  });

  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'Andi' },
      { seatIndex: 2, nickname: 'Budi' },
    ])
  );
  assert.strictEqual(engine.canStart(), true);
  engine.startGame();

  // Bonus roll #1
  let st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.currentTurn, 0);
  assert.strictEqual(st.seats[0].rerollCards, SNAKES_INITIAL_REROLL_CARDS);
  assert.strictEqual(engine.handleAction(0, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.subPhase, 'await_reroll_decision');
  assert.strictEqual(st.pendingRoll?.diceValue, 6);
  assert.strictEqual(engine.handleAction(0, { type: 'confirm_move' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.seats[0].position, 6);
  assert.strictEqual(st.currentTurn, 0, 'Angka 6 pertama harus memberi bonus lempar lagi');
  assert.strictEqual(st.bonusRollsUsed, 1);

  // Bonus roll #2
  assert.strictEqual(engine.handleAction(0, { type: 'roll' }).ok, true);
  assert.strictEqual(engine.handleAction(0, { type: 'confirm_move' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.seats[0].position, 12);
  assert.strictEqual(st.currentTurn, 0, 'Angka 6 kedua harus memberi bonus lempar kedua');
  assert.strictEqual(st.bonusRollsUsed, SNAKES_MAX_BONUS_ROLLS);

  // Bonus roll cap: angka 6 ketiga tetap bergerak, lalu giliran berpindah!
  assert.strictEqual(engine.handleAction(0, { type: 'roll' }).ok, true);
  assert.strictEqual(engine.handleAction(0, { type: 'confirm_move' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.seats[0].position, 18);
  assert.strictEqual(st.currentTurn, 2, 'Setelah 2x bonus, angka 6 ketiga harus mengakhiri giliran');
  assert.strictEqual(st.bonusRollsUsed, 0);

  // Giliran Seat 2: uji Kartu Reroll menghindari ular 17->7 dan mendapat tangga 20->38
  engine.setSeatPositionForTest(2, 15);
  assert.strictEqual(engine.handleAction(2, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(2);
  assert.strictEqual(st.subPhase, 'await_reroll_decision');
  assert.strictEqual(st.pendingRoll?.landingSquare, 17);
  assert.strictEqual(st.pendingRoll?.portal?.id, 'S1');

  assert.strictEqual(engine.handleAction(2, { type: 'reroll' }).ok, true);
  st = engine.getClientStateForViewer(2);
  assert.strictEqual(st.seats[2].rerollCards, 1, 'Kartu Reroll harus berkurang dari 2 menjadi 1');
  assert.strictEqual(st.seats[2].rerollsUsed, 1);
  assert.strictEqual(st.seats[2].position, 38, 'Reroll 5 dari 15 -> 20 -> Tangga ke 38');
  assert.strictEqual(st.seats[2].laddersClimbed, 1);
  assert.strictEqual(st.lastMove?.wasRerolled, true);
  assert.strictEqual(st.lastMove?.rerolledFromDice, 2);
  assert.strictEqual(st.currentTurn, 0);

  // Uji jeda timer (HowToPlayModal)
  engine.setTimerPaused(true, 'Membaca panduan');
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.isPaused, true);
  assert.strictEqual(
    engine.handleAction(0, { type: 'roll' }).ok,
    false,
    'Aksi harus ditolak saat timer dijeda'
  );
  engine.setTimerPaused(false);

  // Uji kemenangan langsung di 100 (tanpa dialog reroll) & broadcast Live Atrium Ticker
  engine.setSeatPositionForTest(0, 96);
  assert.strictEqual(engine.handleAction(0, { type: 'roll' }).ok, true);
  st = engine.getClientStateForViewer(0);
  assert.strictEqual(st.phase, 'round_end');
  assert.strictEqual(st.seats[0].position, SNAKES_MAX_SQUARE);
  assert.strictEqual(st.roundSummary?.winnerSeat, 0);
  assert.strictEqual(announcements.length, 1, 'Pemenang harus dibroadcast ke Live Atrium Ticker');
  assert.strictEqual(announcements[0].gameId, SNAKES_LADDERS_GAME_ID);
  assert.strictEqual(announcements[0].winnerName, 'Andi');

  engine.destroy();
  console.log('✓ Test 4: Bonus lempar 6 (maks 2×), Kartu Reroll, jeda timer & Live Atrium Ticker lolos');
}

function testFourTierCpuRerollLogic(): void {
  // 1. EASY: Acak tanpa peduli ular/tangga
  const easyOnSafeLowRng = easySnakesStrategy.shouldUseReroll({
    seatIndex: 1,
    fromSquare: 10,
    diceValue: 4, // aman -> 14
    rerollCardsLeft: 2,
    bonusRollsUsed: 0,
    opponentPositions: [10],
    rng: () => 0.1,
  });
  const easyOnBigSnakeHighRng = easySnakesStrategy.shouldUseReroll({
    seatIndex: 1,
    fromSquare: 84,
    diceValue: 3, // ular raksasa 87->36!
    rerollCardsLeft: 2,
    bonusRollsUsed: 0,
    opponentPositions: [80],
    rng: () => 0.85,
  });
  assert.strictEqual(easyOnSafeLowRng, true, 'Easy harus bisa reroll acak meski di petak aman');
  assert.strictEqual(easyOnBigSnakeHighRng, false, 'Easy bisa gagal reroll meski kena ular besar');

  // 2. MEDIUM: Hanya reroll saat mendarat di kepala ular besar (drop >= 25)
  assert.strictEqual(
    mediumSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 84,
      diceValue: 3, // 87->36 (-51, ular besar)
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [50],
      rng: () => 0.5,
    }),
    true,
    'Medium wajib reroll pada ular besar 87->36'
  );
  assert.strictEqual(
    mediumSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 15,
      diceValue: 2, // 17->7 (-10, ular kecil)
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [15],
      rng: () => 0.5,
    }),
    false,
    'Medium tidak boleh reroll pada ular kecil 17->7'
  );
  assert.strictEqual(
    mediumSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 70,
      diceValue: 1, // lewat tangga 72->91
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [70],
      rng: () => 0.5,
    }),
    false,
    'Medium tidak boleh reroll hanya untuk mengejar tangga'
  );

  // 3. HARD: EV(1..6) vs petak tujuan — hindari SEMUA ular & kejar tangga dekat
  // Dari petak 68, jangkauan 1..6 adalah 69, 70, 71, 72->91 (Tangga!), 73, 74 (bebas ular -> EV tinggi!)
  const evFrom68 = computeRerollExpectedValue(68, 0);
  const valRoll1From68 = evaluateRollOutcomeValue(68, 1, 0);
  assert.ok(
    evFrom68 > valRoll1From68 + 2.2,
    `EV dari 68 (${evFrom68.toFixed(2)}) harus melampaui roll 1 (${valRoll1From68})`
  );

  assert.strictEqual(
    hardSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 15,
      diceValue: 2, // ular kecil 17->7
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [15],
      rng: () => 0.5,
    }),
    true,
    'Hard harus menghindari semua ular (termasuk 17->7)'
  );
  assert.strictEqual(
    hardSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 68,
      diceValue: 1, // petak 69, melewatkan peluang tangga 72->91 bebas risiko ular
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [65],
      rng: () => 0.5,
    }),
    true,
    'Hard harus memanfaatkan peluang EV mengejar tangga dekat 72->91'
  );
  assert.strictEqual(
    hardSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 2,
      diceValue: 2, // mendarat tepat di tangga 4->25!
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [5],
      rng: () => 0.5,
    }),
    false,
    'Hard tidak boleh reroll saat sudah mendarat di tangga bagus'
  );

  // 4. UNBEATABLE: Markov EV + posisi lawan (hemat kartu di awal, agresif di zona 70–99 / lawan mengancam)
  const turnsKeepSnake87 = evaluateOutcomeExpectedTurns(84, 3, 0);
  const turnsRerollFrom84 = computeRerollExpectedTurns(84, 0);
  assert.ok(
    turnsKeepSnake87 > turnsRerollFrom84 + 2.0,
    'Markov EV harus menunjukkan reroll di 84 menghindari 87->36 menghemat banyak giliran'
  );

  // Hemat kartu saat ular kecil 17->7 di awal permainan
  assert.strictEqual(
    unbeatableSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 15,
      diceValue: 2, // ular kecil 17->7 di awal game
      rerollCardsLeft: 2,
      bonusRollsUsed: 0,
      opponentPositions: [12],
      rng: () => 0.5,
    }),
    false,
    'Unbeatable harus menyimpan Kartu Reroll di awal game saat hanya kena ular kecil 17->7'
  );

  // Zona 70–99: wajib pakai Reroll saat kena ular 93->73 atau 98->65
  assert.strictEqual(
    unbeatableSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 91,
      diceValue: 2, // 93->73 di zona 70–99
      rerollCardsLeft: 1,
      bonusRollsUsed: 0,
      opponentPositions: [85],
      rng: () => 0.5,
    }),
    true,
    'Unbeatable wajib pakai Reroll di zona 70–99 untuk menghindari ular 93->73'
  );

  assert.strictEqual(
    unbeatableSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 96,
      diceValue: 2, // 98->65 tepat sebelum finish saat lawan di 89
      rerollCardsLeft: 1,
      bonusRollsUsed: 0,
      opponentPositions: [89],
      rng: () => 0.5,
    }),
    true,
    'Unbeatable wajib menghindari ular 98->65 saat lawan bisa menyalip ke 100'
  );

  // Ular panjang 62->19 (-43) saat lawan di 58 bisa menyalip jauh
  assert.strictEqual(
    unbeatableSnakesStrategy.shouldUseReroll({
      seatIndex: 1,
      fromSquare: 59,
      diceValue: 3, // 62->19 (-43)
      rerollCardsLeft: 1,
      bonusRollsUsed: 0,
      opponentPositions: [58],
      rng: () => 0.5,
    }),
    true,
    'Unbeatable wajib menghindari ular panjang 62->19 yang membuat lawan menyalip jauh'
  );

  console.log('✓ Test 5: Logika Kartu Reroll CPU 4-Level (Easy, Medium, Hard, Unbeatable) lolos');
}

function testFullGamesAndAiBenchmark(): void {
  // 1. Uji pertandingan penuh 4 pemain CPU (semua 4 tingkat kesulitan) berjalan sampai selesai
  const rng4 = createSeededRng(20261229);
  const engine4 = new SnakesLaddersEngine('snakes-4p', makeCallbacks(), {
    instantMode: true,
    rng: rng4,
  });
  engine4.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'CPU Easy', isBot: true, botDifficulty: 'easy' },
      { seatIndex: 1, nickname: 'CPU Medium', isBot: true, botDifficulty: 'medium' },
      { seatIndex: 2, nickname: 'CPU Hard', isBot: true, botDifficulty: 'hard' },
      { seatIndex: 3, nickname: 'CPU Unbeatable', isBot: true, botDifficulty: 'unbeatable' },
    ])
  );
  engine4.startGame();
  const st4 = engine4.getClientStateForViewer(null);
  assert.strictEqual(st4.phase, 'round_end', 'Game 4 pemain harus selesai hingga round_end');
  assert.ok(st4.roundSummary !== null);
  assert.strictEqual(st4.seats[st4.roundSummary!.winnerSeat].position, 100);
  engine4.destroy();

  // 2. Benchmark 300 pertandingan 1v1: Unbeatable VS Easy (tukar kursi pertama secara adil)
  const rngBench = createSeededRng(998877);
  let unbeatableWins = 0;
  let easyWins = 0;
  const totalGames = 300;

  for (let i = 0; i < totalGames; i += 1) {
    const unbeatableFirst = i % 2 === 0;
    const uSeat: SeatIndex = unbeatableFirst ? 0 : 2;
    const eSeat: SeatIndex = unbeatableFirst ? 2 : 0;

    const eng = new SnakesLaddersEngine(`bench-${i}`, makeCallbacks(), {
      instantMode: true,
      rng: rngBench,
    });
    eng.syncSeats(
      makeSeats([
        {
          seatIndex: 0,
          nickname: unbeatableFirst ? 'Unbeatable' : 'Easy',
          isBot: true,
          botDifficulty: unbeatableFirst ? 'unbeatable' : 'easy',
        },
        {
          seatIndex: 2,
          nickname: unbeatableFirst ? 'Easy' : 'Unbeatable',
          isBot: true,
          botDifficulty: unbeatableFirst ? 'easy' : 'unbeatable',
        },
      ])
    );
    eng.startGame();
    const res = eng.getClientStateForViewer(null);
    assert.strictEqual(res.phase, 'round_end');
    if (res.roundSummary?.winnerSeat === uSeat) {
      unbeatableWins += 1;
    } else if (res.roundSummary?.winnerSeat === eSeat) {
      easyWins += 1;
    }
    eng.destroy();
  }

  const winRate = (unbeatableWins / totalGames) * 100;
  assert.ok(
    unbeatableWins > easyWins,
    `Unbeatable (${unbeatableWins}) harus mengungguli Easy (${easyWins}) dalam ${totalGames} game`
  );
  console.log(
    `✓ Test 6: Simulasi 4-pemain & benchmark ${totalGames} game (Unbeatable ${winRate.toFixed(
      1
    )}% vs Easy ${(100 - winRate).toFixed(1)}%) lolos`
  );
}

function main(): void {
  console.log('=== Menjalankan Tes Otomatis 3D Ular Tangga (Snakes & Ladders) ===');
  testBoustrophedonPath();
  testPortalIntegrity();
  testLadderSnakeAndBounce();
  testEngineBonusRollsRerollAndTicker();
  testFourTierCpuRerollLogic();
  testFullGamesAndAiBenchmark();
  console.log('=== SEMUA TES 3D ULAR TANGGA LOLOS 100% ===');
}

main();
