import assert from 'node:assert/strict';
import {
  CAPSA_RANK_ORDER,
  CAPSA_SUIT_ORDER,
  CardRank,
  CardSuit,
  CpuDifficulty,
  PlayingCard,
  SeatInfo,
  canBeatCapsaCombo,
  evaluateCapsaCombo,
  getCapsaCardStrength,
  validateCapsaPlay,
} from '@3dgames/shared';
import { CapsaBantingEngine } from '../src/games/capsa-banting/CapsaBantingEngine';
import { getCapsaBotStrategy } from '../src/games/capsa-banting/ai';

let seq = 0;
function c(rank: CardRank, suit: CardSuit): PlayingCard {
  seq += 1;
  return { id: `t${seq}-${suit[0]}${rank}`, rank, suit };
}

function makeHuman(seatIndex: 0 | 1 | 2 | 3, nickname: string): SeatInfo {
  return {
    seatIndex,
    playerId: `human-${seatIndex}`,
    nickname,
    isBot: false,
    botTakeover: false,
    connected: true,
    score: 0,
  };
}

function makeBot(seatIndex: 0 | 1 | 2 | 3, difficulty: CpuDifficulty, label?: string): SeatInfo {
  return {
    seatIndex,
    playerId: `cpu-${difficulty}-${seatIndex}`,
    nickname: label ?? `CPU-${difficulty.toUpperCase()}-${seatIndex}`,
    isBot: true,
    botDifficulty: difficulty,
    botTakeover: false,
    connected: true,
    score: 0,
  };
}

function testCardOrderingAndSuits(): void {
  console.log('\n[1/7] Menguji urutan angka 3..2 & bunga Wajik(♦) < Keriting(♣) < Hati(♥) < Sekop(♠)...');

  assert.equal(getCapsaCardStrength('3', 'diamonds'), 0, '3♦ wajib bernilai 0 (terlemah)');
  assert.equal(getCapsaCardStrength('2', 'spades'), 51, '2♠ wajib bernilai 51 (terkuat)');

  // Verifikasi strict ascending pada seluruh 13 angka x 4 bunga
  let prev = -1;
  for (const rank of CAPSA_RANK_ORDER) {
    for (const suit of CAPSA_SUIT_ORDER) {
      const val = getCapsaCardStrength(rank, suit);
      assert.ok(val > prev, `Urutan ${rank}${suit} (${val}) harus lebih besar dari ${prev}`);
      prev = val;
    }
  }
  assert.equal(prev, 51);

  // 2♦ harus mengalahkan A♠
  assert.ok(
    getCapsaCardStrength('2', 'diamonds') > getCapsaCardStrength('A', 'spades'),
    'Angka 2 (2♦) harus lebih kuat daripada As Sekop (A♠)'
  );

  // Tie-breaker bunga pada angka sama: ♦ < ♣ < ♥ < ♠
  assert.ok(getCapsaCardStrength('K', 'diamonds') < getCapsaCardStrength('K', 'clubs'));
  assert.ok(getCapsaCardStrength('K', 'clubs') < getCapsaCardStrength('K', 'hearts'));
  assert.ok(getCapsaCardStrength('K', 'hearts') < getCapsaCardStrength('K', 'spades'));

  console.log('  [PASS] Urutan 3..2 dan tie-breaker ♦ < ♣ < ♥ < ♠ terverifikasi!');
}

function testComboValidationHierarchyAndBomb(): void {
  console.log('\n[2/7] Menguji kombinasi 1/2/3/5 kartu & aturan BOM potong Single 2...');

  // Single
  const s3d = evaluateCapsaCombo([c('3', 'diamonds')])!;
  const s3s = evaluateCapsaCombo([c('3', 'spades')])!;
  const sAs = evaluateCapsaCombo([c('A', 'spades')])!;
  const s2d = evaluateCapsaCombo([c('2', 'diamonds')])!;
  const s2s = evaluateCapsaCombo([c('2', 'spades')])!;
  assert.equal(canBeatCapsaCombo(s3s, s3d).valid, true);
  assert.equal(canBeatCapsaCombo(s2d, sAs).valid, true);
  assert.equal(canBeatCapsaCombo(s2s, s2d).valid, true);
  assert.equal(canBeatCapsaCombo(s2d, s2s).valid, false);

  // Pair (tie-breaker bunga tertinggi di pair)
  const pair7Low = evaluateCapsaCombo([c('7', 'diamonds'), c('7', 'clubs')])!;
  const pair7High = evaluateCapsaCombo([c('7', 'hearts'), c('7', 'spades')])!;
  const pair2 = evaluateCapsaCombo([c('2', 'diamonds'), c('2', 'clubs')])!;
  assert.equal(canBeatCapsaCombo(pair7High, pair7Low).valid, true);
  assert.equal(canBeatCapsaCombo(pair2, pair7High).valid, true);
  assert.equal(evaluateCapsaCombo([c('7', 'spades'), c('8', 'spades')]), null);

  // Tris
  const tris5 = evaluateCapsaCombo([c('5', 'diamonds'), c('5', 'clubs'), c('5', 'hearts')])!;
  const tris2 = evaluateCapsaCombo([c('2', 'diamonds'), c('2', 'clubs'), c('2', 'spades')])!;
  assert.equal(tris5.type, 'tris');
  assert.equal(canBeatCapsaCombo(tris2, tris5).valid, true);
  // Pair tidak bisa memotong Tris
  assert.equal(canBeatCapsaCombo(pair2, tris5).valid, false);

  // 5-Card Hierarchy: Straight < Flush < Full House < Four of a Kind (+1) < Straight Flush
  const straight = evaluateCapsaCombo([
    c('3', 'diamonds'),
    c('4', 'clubs'),
    c('5', 'hearts'),
    c('6', 'spades'),
    c('7', 'diamonds'),
  ])!;
  const straightHigh = evaluateCapsaCombo([
    c('10', 'diamonds'),
    c('J', 'clubs'),
    c('Q', 'hearts'),
    c('K', 'spades'),
    c('A', 'clubs'),
  ])!;
  const flush = evaluateCapsaCombo([
    c('3', 'clubs'),
    c('5', 'clubs'),
    c('8', 'clubs'),
    c('J', 'clubs'),
    c('K', 'clubs'),
  ])!;
  const flushHigher = evaluateCapsaCombo([
    c('3', 'diamonds'),
    c('5', 'diamonds'),
    c('8', 'diamonds'),
    c('J', 'diamonds'),
    c('2', 'diamonds'),
  ])!;
  const fullHouse = evaluateCapsaCombo([
    c('9', 'diamonds'),
    c('9', 'clubs'),
    c('9', 'hearts'),
    c('4', 'spades'),
    c('4', 'diamonds'),
  ])!;
  const fullHouseHigher = evaluateCapsaCombo([
    c('K', 'diamonds'),
    c('K', 'clubs'),
    c('K', 'hearts'),
    c('3', 'spades'),
    c('3', 'clubs'),
  ])!;
  const fourKind = evaluateCapsaCombo([
    c('6', 'diamonds'),
    c('6', 'clubs'),
    c('6', 'hearts'),
    c('6', 'spades'),
    c('3', 'clubs'),
  ])!;
  const straightFlush = evaluateCapsaCombo([
    c('7', 'hearts'),
    c('8', 'hearts'),
    c('9', 'hearts'),
    c('10', 'hearts'),
    c('J', 'hearts'),
  ])!;
  const royalStraightFlush = evaluateCapsaCombo([
    c('10', 'spades'),
    c('J', 'spades'),
    c('Q', 'spades'),
    c('K', 'spades'),
    c('A', 'spades'),
  ])!;

  assert.equal(straight.type, 'straight');
  assert.equal(flush.type, 'flush');
  assert.equal(fullHouse.type, 'full_house');
  assert.equal(fourKind.type, 'four_of_a_kind');
  assert.equal(straightFlush.type, 'straight_flush');
  assert.equal(fourKind.isBomb, true);
  assert.equal(straightFlush.isBomb, true);

  assert.equal(canBeatCapsaCombo(straightHigh, straight).valid, true);
  assert.equal(canBeatCapsaCombo(flush, straightHigh).valid, true);
  assert.equal(canBeatCapsaCombo(flushHigher, flush).valid, true);
  assert.equal(canBeatCapsaCombo(fullHouse, flushHigher).valid, true);
  assert.equal(canBeatCapsaCombo(fullHouseHigher, fullHouse).valid, true);
  assert.equal(canBeatCapsaCombo(fourKind, fullHouseHigher).valid, true);
  assert.equal(canBeatCapsaCombo(straightFlush, fourKind).valid, true);
  assert.equal(canBeatCapsaCombo(royalStraightFlush, straightFlush).valid, true);

  // 4 kartu (tanpa kicker) tidak sah
  assert.equal(
    evaluateCapsaCombo([c('6', 'diamonds'), c('6', 'clubs'), c('6', 'hearts'), c('6', 'spades')]),
    null,
    '4 kartu tidak boleh sah tanpa 1 kicker'
  );

  // Aturan BOM: Four of a Kind (+1) dan Straight Flush BISA memotong Single 2 (termasuk 2♠!)
  const bombCut1 = canBeatCapsaCombo(fourKind, s2s);
  assert.equal(bombCut1.valid, true, 'Four of a Kind (+1) wajib bisa memotong Single 2♠');
  assert.equal(bombCut1.isBombCut, true);

  const bombCut2 = canBeatCapsaCombo(straightFlush, s2d);
  assert.equal(bombCut2.valid, true, 'Straight Flush wajib bisa memotong Single 2♦');
  assert.equal(bombCut2.isBombCut, true);

  // Bom TIDAK memotong Single non-2 (mis. A♠)
  const invalidBombOnAce = canBeatCapsaCombo(fourKind, sAs);
  assert.equal(invalidBombOnAce.valid, false, 'Bom tidak boleh memotong Single selain angka 2');

  // Syarat 3♦ pada pembukaan ronde
  const badOpening = validateCapsaPlay([c('4', 'diamonds')], null, true);
  assert.equal(badOpening.ok, false, 'Pembukaan ronde tanpa 3♦ harus ditolak');
  const goodOpening = validateCapsaPlay([c('3', 'diamonds')], null, true);
  assert.equal(goodOpening.ok, true, 'Pembukaan ronde dengan 3♦ harus diterima');

  console.log('  [PASS] Seluruh kombinasi 1/2/3/5 kartu, hierarki, syarat 3♦, & Bom potong 2 lolos!');
}

function testOpeningClockwisePassControlAndPrivacy(): void {
  console.log('\n[3/7] Menguji pembukaan 3♦, putaran searah jarum jam (0→1→2→3), Pass→Control, & privasi state...');

  const h0 = [c('5', 'clubs'), c('8', 'hearts'), c('K', 'spades')];
  const h1 = [c('3', 'diamonds'), c('9', 'diamonds'), c('2', 'spades')]; // Pemegang 3♦ -> Seat 1 jalan dulu!
  const h2 = [c('4', 'spades'), c('10', 'clubs'), c('A', 'hearts')];
  const h3 = [c('6', 'hearts'), c('J', 'diamonds'), c('Q', 'clubs')];

  const engine = new CapsaBantingEngine(
    'test-flow',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, scriptedHands: [h0, h1, h2, h3] }
  );
  engine.syncSeats([
    makeHuman(0, 'Alice'),
    makeHuman(1, 'Budi'),
    makeHuman(2, 'Citra'),
    makeHuman(3, 'Dedi'),
  ]);
  engine.startGame();

  // Cek privasi state untuk Seat 0 vs Seat 1
  const view0 = engine.getClientStateForViewer(0);
  assert.equal(view0.currentTurn, 1, 'Seat 1 (pemegang 3♦) wajib jalan pertama');
  assert.equal(view0.isFirstMoveOfRound, true);
  assert.equal(view0.seats[0].hand.length, 3, 'Pemain sendiri menerima kartunya');
  assert.equal(view0.seats[1].hand.length, 0, 'Kartu lawan WAJIB disembunyikan dari socket pemain lain');
  assert.equal(view0.seats[1].handCount, 3, 'Counter sisa kartu lawan tetap dikirim');

  // Seat 1 tidak boleh Pass pada pembukaan & tidak boleh banting kartu tanpa 3♦
  assert.equal(engine.handleAction(1, { type: 'pass' }).ok, false);
  assert.equal(engine.handleAction(1, { type: 'play', cardIds: [h1[1].id] }).ok, false);

  // Seat 1 banting 3♦ -> giliran pindah searah jarum jam ke Seat 2
  assert.equal(engine.handleAction(1, { type: 'play', cardIds: [h1[0].id] }).ok, true);
  assert.equal(engine.getClientStateForViewer(null).currentTurn, 2, 'Setelah Kursi 1 -> Kursi 2');

  // Seat 2 banting 4♠ -> giliran pindah ke Seat 3
  assert.equal(engine.handleAction(2, { type: 'play', cardIds: [h2[0].id] }).ok, true);
  assert.equal(engine.getClientStateForViewer(null).currentTurn, 3, 'Setelah Kursi 2 -> Kursi 3');

  // Seat 3 Pass -> giliran pindah ke Seat 0
  assert.equal(engine.handleAction(3, { type: 'pass' }).ok, true);
  assert.equal(engine.getClientStateForViewer(null).currentTurn, 0, 'Setelah Kursi 3 -> Kursi 0');
  assert.equal(engine.getClientStateForViewer(null).seats[3].hasPassed, true);

  // Seat 0 Pass -> giliran pindah ke Seat 1
  assert.equal(engine.handleAction(0, { type: 'pass' }).ok, true);
  assert.equal(engine.getClientStateForViewer(null).currentTurn, 1, 'Setelah Kursi 0 -> Kursi 1');

  // Seat 1 banting 2♠ -> reset Pass semua pemain, giliran ke Seat 2
  assert.equal(engine.handleAction(1, { type: 'play', cardIds: [h1[2].id] }).ok, true);
  const after2s = engine.getClientStateForViewer(null);
  assert.equal(after2s.currentTurn, 2);
  assert.equal(after2s.seats[3].hasPassed, false, 'Pass direset saat ada bantingan baru');

  // 3 pemain lain Pass (Seat 2, Seat 3, Seat 0) -> Seat 1 mendapat CONTROL penuh!
  assert.equal(engine.handleAction(2, { type: 'pass' }).ok, true);
  assert.equal(engine.handleAction(3, { type: 'pass' }).ok, true);
  assert.equal(engine.handleAction(0, { type: 'pass' }).ok, true);

  const afterControl = engine.getClientStateForViewer(1);
  assert.equal(afterControl.currentTurn, 1, 'Setelah 3 pemain Pass, Seat 1 memegang control');
  assert.equal(afterControl.isFreeTurn, true, 'isFreeTurn harus true saat memegang control');
  assert.equal(afterControl.currentPlay, null, 'Meja harus bersih saat control baru dimulai');
  assert.equal(engine.handleAction(1, { type: 'pass' }).ok, false, 'Pemegang control tidak boleh Pass');

  engine.destroy();
  console.log('  [PASS] Pembukaan 3♦, putaran 0→1→2→3, Pass→Control, & privasi state lolos!');
}

function testScoringAndDoublePenalties(): void {
  console.log('\n[4/7] Menguji menang 0 kartu & penalti 2× (sisa ≥ 10 kartu atau memegang angka 2)...');

  // Seat 0 hanya punya 3♦ -> langsung habis di bantingan pertama dan menang!
  const h0 = [c('3', 'diamonds')];
  // Seat 1: 5 kartu tanpa 2 -> penalti 5 x 1 = -5
  const h1 = [
    c('4', 'clubs'),
    c('5', 'clubs'),
    c('6', 'clubs'),
    c('7', 'clubs'),
    c('8', 'diamonds'),
  ];
  // Seat 2: 4 kartu TAPI pegang 2♥ -> penalti 4 x 2 = -8
  const h2 = [
    c('9', 'spades'),
    c('10', 'hearts'),
    c('J', 'clubs'),
    c('2', 'hearts'),
  ];
  // Seat 3: 10 kartu tanpa 2 -> penalti 10 x 2 = -20
  const h3 = [
    c('3', 'clubs'),
    c('3', 'hearts'),
    c('4', 'diamonds'),
    c('4', 'hearts'),
    c('5', 'diamonds'),
    c('5', 'hearts'),
    c('6', 'diamonds'),
    c('7', 'hearts'),
    c('8', 'spades'),
    c('9', 'clubs'),
  ];

  const engine = new CapsaBantingEngine(
    'test-score',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, scriptedHands: [h0, h1, h2, h3] }
  );
  engine.syncSeats([
    makeHuman(0, 'Juara'),
    makeHuman(1, 'Normal5'),
    makeHuman(2, 'HoldTwo4'),
    makeHuman(3, 'TenCards'),
  ]);
  engine.startGame();

  assert.equal(engine.handleAction(0, { type: 'play', cardIds: [h0[0].id] }).ok, true);

  const st = engine.getClientStateForViewer(0);
  assert.equal(st.phase, 'round_end');
  assert.ok(st.roundSummary);
  assert.equal(st.roundSummary.winnerSeat, 0);

  const row0 = st.roundSummary.rows[0];
  const row1 = st.roundSummary.rows[1];
  const row2 = st.roundSummary.rows[2];
  const row3 = st.roundSummary.rows[3];

  assert.equal(row1.multiplier, 1);
  assert.equal(row1.roundDelta, -5);
  assert.equal(row2.multiplier, 2);
  assert.equal(row2.heldTwo, true);
  assert.equal(row2.roundDelta, -8);
  assert.equal(row3.multiplier, 2);
  assert.equal(row3.remainingCount, 10);
  assert.equal(row3.roundDelta, -20);
  assert.equal(row0.roundDelta, 5 + 8 + 20, 'Pemenang memperoleh total penalti seluruh lawan (+33)');

  engine.destroy();
  console.log('  [PASS] Perhitungan skor & penalti 2× (sisa ≥ 10 / pegang 2) akurat!');
}

function testTimerPauseForHowToPlay(): void {
  console.log('\n[5/7] Menguji jeda timer giliran saat HowToPlayModal terbuka...');

  const engine = new CapsaBantingEngine(
    'test-pause',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: false }
  );
  engine.syncSeats([
    makeHuman(0, 'P0'),
    makeHuman(1, 'P1'),
    makeHuman(2, 'P2'),
    makeHuman(3, 'P3'),
  ]);
  engine.startGame();

  const starter = engine.getClientStateForViewer(null).currentTurn;
  engine.setTimerPaused(true, 'Membaca panduan Cara Bermain');
  const paused = engine.getClientStateForViewer(starter);
  assert.equal(paused.isPaused, true);
  assert.equal(paused.turnDeadline, null);

  const blocked = engine.handleAction(starter, {
    type: 'play',
    cardIds: [paused.seats[starter].hand[0].id],
  });
  assert.equal(blocked.ok, false, 'Aksi wajib ditolak saat timer sedang dijeda');

  engine.setTimerPaused(false);
  const resumed = engine.getClientStateForViewer(starter);
  assert.equal(resumed.isPaused, false);
  assert.ok(resumed.turnDeadline !== null);

  engine.destroy();
  console.log('  [PASS] Jeda & lanjut timer HowToPlayModal berfungsi presisi!');
}

function testUnbeatableDefensiveBlockingAndBossCard(): void {
  console.log('\n[6/7] Menguji taktik defensif blokir lawan 1 kartu & Boss Card Counting AI Unbeatable...');

  const unbeatable = getCapsaBotStrategy('unbeatable');

  // Skenario 1: Lawan berikutnya hanya tersisa 1 kartu! Meja sedang Single 7♦.
  // Tangan AI punya 8♣, Q♥, dan 2♠ -> Unbeatable WAJIB memblokir dengan kartu TERKUAT (2♠), bukan 8♣!
  const c8 = c('8', 'clubs');
  const cQ = c('Q', 'hearts');
  const c2s = c('2', 'spades');
  const decisionBlock = unbeatable.decideAction({
    seatIndex: 0,
    hand: [c8, cQ, c2s],
    currentCombo: evaluateCapsaCombo([c('7', 'diamonds')])!,
    lastPlayedSeat: 3,
    isFirstMoveOfRound: false,
    isFreeTurn: false,
    playedCards: [],
    seatCardCounts: [3, 1, 6, 5],
  });
  assert.equal(decisionBlock.type, 'play');
  if (decisionBlock.type === 'play') {
    assert.equal(
      decisionBlock.cards[0].rank,
      '2',
      'Saat lawan tersisa 1 kartu pada Single, Unbeatable wajib memblokir dengan Single terbesar (2♠)'
    );
  }

  // Skenario 2: Free Turn saat lawan tersisa 1 kartu, tangan AI punya Pair 5 + Single 4♦ + Single A♠
  // Unbeatable WAJIB memilih Pair 5 agar lawan 1 kartu tidak bisa membanting sama sekali!
  const p5a = c('5', 'diamonds');
  const p5b = c('5', 'clubs');
  const s4 = c('4', 'diamonds');
  const sA = c('A', 'spades');
  const decisionAntiSingle = unbeatable.decideAction({
    seatIndex: 0,
    hand: [s4, p5a, p5b, sA],
    currentCombo: null,
    lastPlayedSeat: 0,
    isFirstMoveOfRound: false,
    isFreeTurn: true,
    playedCards: [],
    seatCardCounts: [4, 1, 5, 4],
  });
  assert.equal(decisionAntiSingle.type, 'play');
  if (decisionAntiSingle.type === 'play') {
    assert.equal(
      decisionAntiSingle.cards.length,
      2,
      'Saat pegang control dan ada lawan 1 kartu, Unbeatable wajib menghindari Single dan membuka Pair/kombinasi multi-kartu'
    );
  }

  console.log('  [PASS] Taktik defensif blokir 1–2 kartu & Boss Card Counting AI Unbeatable lolos!');
}

function run50MatchSimulation(): void {
  console.log('\n[7/7] Menjalankan Simulasi 50 Pertandingan (Unbeatable vs Easy + Benchmark 4-Tier)...');

  // Bagian A: 50 Pertandingan (1x Unbeatable vs 3x Easy, posisi kursi diputar setiap ronde agar adil)
  const MATCHES = 50;
  let unbeatableWins = 0;
  let totalEasyWins = 0;
  let unbeatableTotalScore = 0;
  let avgEasyScore = 0;
  let bombCutsObserved = 0;

  for (let m = 0; m < MATCHES; m++) {
    const uSeat = (m % 4) as 0 | 1 | 2 | 3;
    const engine = new CapsaBantingEngine(
      `sim-u-vs-e-${m}`,
      {
        onStateChange: () => {},
        onSystemMessage: (msg) => {
          if (msg.includes('MEMOTONG Single 2')) bombCutsObserved += 1;
        },
      },
      { instantMode: true }
    );

    const seats: SeatInfo[] = ([0, 1, 2, 3] as const).map((idx) =>
      idx === uSeat
        ? makeBot(idx, 'unbeatable', 'CPU-UNBEATABLE')
        : makeBot(idx, 'easy', `CPU-EASY-${idx}`)
    );
    engine.syncSeats(seats);
    engine.startGame();

    const st = engine.getClientStateForViewer(null);
    assert.equal(st.phase, 'round_end', `Match #${m + 1} harus selesai bersih ke round_end`);
    assert.ok(st.roundSummary);

    if (st.roundSummary.winnerSeat === uSeat) {
      unbeatableWins += 1;
    } else {
      totalEasyWins += 1;
    }

    for (const row of st.roundSummary.rows) {
      if (row.seatIndex === uSeat) {
        unbeatableTotalScore += row.roundDelta;
      } else {
        avgEasyScore += row.roundDelta;
      }
    }

    engine.destroy();
  }

  const avgEasyWinsPerSeat = totalEasyWins / 3;
  const meanEasyScorePerSeat = avgEasyScore / 3;
  const unbeatableWinRate = (unbeatableWins / MATCHES) * 100;

  console.log(`  [A] 50 Match (1x Unbeatable vs 3x Easy):`);
  console.log(
    `      Unbeatable: ${unbeatableWins}/${MATCHES} menang (${unbeatableWinRate.toFixed(1)}%) | Total Skor: ${unbeatableTotalScore >= 0 ? '+' : ''}${unbeatableTotalScore}`
  );
  console.log(
    `      Rata-rata per CPU Easy: ${avgEasyWinsPerSeat.toFixed(1)}/${MATCHES} menang (${((avgEasyWinsPerSeat / MATCHES) * 100).toFixed(1)}%) | Total Skor: ${meanEasyScorePerSeat.toFixed(1)}`
  );
  console.log(`      Bom potong Single 2 teramati: ${bombCutsObserved}x`);

  assert.ok(
    unbeatableWins > avgEasyWinsPerSeat * 2,
    `Unbeatable (${unbeatableWins} menang) harus mendominasi jauh di atas rata-rata Easy (${avgEasyWinsPerSeat.toFixed(1)} menang)`
  );
  assert.ok(
    unbeatableTotalScore > meanEasyScorePerSeat + 200,
    `Total skor Unbeatable (${unbeatableTotalScore}) harus jauh mengungguli Easy (${meanEasyScorePerSeat.toFixed(1)})`
  );

  // Bagian B: 50 Pertandingan 4-Tier (Easy vs Medium vs Hard vs Unbeatable dalam 1 meja)
  const tierWins: Record<CpuDifficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
    unbeatable: 0,
  };
  const tierScores: Record<CpuDifficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
    unbeatable: 0,
  };
  const tiers: CpuDifficulty[] = ['easy', 'medium', 'hard', 'unbeatable'];

  for (let m = 0; m < MATCHES; m++) {
    const engine = new CapsaBantingEngine(
      `sim-4tier-${m}`,
      { onStateChange: () => {}, onSystemMessage: () => {} },
      { instantMode: true }
    );
    const rotated = ([0, 1, 2, 3] as const).map((idx) => {
      const diff = tiers[(idx + m) % 4];
      return makeBot(idx, diff, `CPU-${diff.toUpperCase()}`);
    });
    engine.syncSeats(rotated);
    engine.startGame();

    const st = engine.getClientStateForViewer(null);
    assert.equal(st.phase, 'round_end');
    assert.ok(st.roundSummary);

    const winnerDiff = rotated[st.roundSummary.winnerSeat].botDifficulty!;
    tierWins[winnerDiff] += 1;

    for (const row of st.roundSummary.rows) {
      const diff = rotated[row.seatIndex].botDifficulty!;
      tierScores[diff] += row.roundDelta;
    }
    engine.destroy();
  }

  console.log(`  [B] 50 Match 4-Tier (Easy vs Medium vs Hard vs Unbeatable):`);
  for (const diff of tiers) {
    const sign = tierScores[diff] >= 0 ? '+' : '';
    console.log(
      `      - ${diff.padEnd(11)} | Menang: ${String(tierWins[diff]).padStart(2)}/${MATCHES} (${((tierWins[diff] / MATCHES) * 100).toFixed(1).padStart(4)}%) | Skor: ${(sign + tierScores[diff]).padStart(5)}`
    );
  }

  assert.ok(
    tierWins.unbeatable > tierWins.easy && tierScores.unbeatable > tierScores.easy,
    `Di meja 4-tier, Unbeatable (${tierWins.unbeatable} menang, skor ${tierScores.unbeatable}) harus mengungguli Easy (${tierWins.easy} menang, skor ${tierScores.easy})`
  );

  console.log('  [PASS] Simulasi 50 pertandingan & dominasi Unbeatable atas Easy terverifikasi!');
}

async function main(): Promise<void> {
  console.log('=== 3DGamesRepos: Automated Tests & 50-Match Simulation — 3D Capsa Banting ===');
  testCardOrderingAndSuits();
  testComboValidationHierarchyAndBomb();
  testOpeningClockwisePassControlAndPrivacy();
  testScoringAndDoublePenalties();
  testTimerPauseForHowToPlay();
  testUnbeatableDefensiveBlockingAndBossCard();
  run50MatchSimulation();
  console.log('\n[ALL CAPSA BANTING TESTS & SIMULATIONS PASSED]');
}

main().catch((err) => {
  console.error('\n[CAPSA BANTING TEST FAILED]', err);
  process.exit(1);
});
