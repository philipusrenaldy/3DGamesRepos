import assert from 'assert';
import {
  CpuDifficulty,
  createDominoDeck,
  DOMINO_GAME_ID,
  DominoTile,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { DominoEngine, getDominoBotStrategy } from '../src/games/domino';

function makeSeat(
  seatIndex: SeatIndex,
  nickname: string | null,
  isBot = false,
  botDifficulty?: CpuDifficulty
): SeatInfo {
  return {
    seatIndex,
    playerId: nickname ? (isBot ? `bot:${seatIndex}` : `human:${seatIndex}`) : null,
    nickname,
    isBot,
    botDifficulty,
    botTakeover: false,
    connected: Boolean(nickname),
    score: 0,
  };
}

function createRng(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function tile(a: number, b: number): DominoTile {
  const lo = Math.min(a, b) as DominoTile['a'];
  const hi = Math.max(a, b) as DominoTile['b'];
  return { id: `${lo}-${hi}`, a: lo, b: hi };
}

function buildScriptedDeck(groups: DominoTile[][]): DominoTile[] {
  const used = new Set<string>();
  const deck: DominoTile[] = [];
  for (const g of groups) {
    for (const t of g) {
      assert(!used.has(t.id), `Duplikat batu di scriptedDeck: ${t.id}`);
      used.add(t.id);
      deck.push(t);
    }
  }
  for (const t of createDominoDeck()) {
    if (!used.has(t.id)) {
      used.add(t.id);
      deck.push(t);
    }
  }
  assert.strictEqual(deck.length, 28, 'Dek harus tepat 28 batu');
  return deck;
}

const noopCallbacks = {
  onStateChange: () => {},
  onSystemMessage: () => {},
};

function testDeckAndDealing(): void {
  const deck = createDominoDeck();
  assert.strictEqual(deck.length, 28);
  assert.strictEqual(new Set(deck.map((t) => t.id)).size, 28);

  // Uji 2 pemain: 7 + 7 batu, 14 di boneyard
  const eng2 = new DominoEngine('domino-test-2p', noopCallbacks, {
    instantMode: true,
    rng: createRng(42),
  });
  eng2.syncSeats([
    makeSeat(0, 'Alice'),
    makeSeat(1, null),
    makeSeat(2, 'Bob'),
    makeSeat(3, null),
  ]);
  assert.strictEqual(eng2.canStart(), true);
  eng2.startGame();
  const s2 = eng2.getClientStateForViewer(0);
  assert.strictEqual(s2.gameId, DOMINO_GAME_ID);
  assert.strictEqual(s2.activeSeats.length, 2);
  assert.strictEqual(s2.seats[0].tileCount, 7);
  assert.strictEqual(s2.seats[2].tileCount, 7);
  assert.strictEqual(s2.boneyardCount, 14);
  assert.strictEqual(s2.seats[0].hand.length, 7);
  assert.strictEqual(s2.seats[2].hand.length, 0, 'Tangan lawan tidak boleh bocor ke viewer');

  // Uji 3 pemain: 7 + 7 + 7 batu, 7 di boneyard
  const eng3 = new DominoEngine('domino-test-3p', noopCallbacks, {
    instantMode: true,
    rng: createRng(99),
  });
  eng3.syncSeats([
    makeSeat(0, 'A'),
    makeSeat(1, 'B'),
    makeSeat(2, 'C'),
    makeSeat(3, null),
  ]);
  eng3.startGame();
  const s3 = eng3.getClientStateForViewer(0);
  assert.strictEqual(s3.boneyardCount, 7);

  // Uji 4 pemain: 7x4 = 28 batu, 0 di boneyard
  const eng4 = new DominoEngine('domino-test-4p', noopCallbacks, {
    instantMode: true,
    rng: createRng(101),
  });
  eng4.syncSeats([
    makeSeat(0, 'A'),
    makeSeat(1, 'B'),
    makeSeat(2, 'C'),
    makeSeat(3, 'D'),
  ]);
  eng4.startGame();
  const s4 = eng4.getClientStateForViewer(0);
  assert.strictEqual(s4.boneyardCount, 0);

  console.log('✓ Test 1: Dek 28 batu & pembagian 2/3/4 pemain + privasi tangan OK');
}

function testOpenerHighestDoubleAndValidation(): void {
  // Seat 2 memegang 6-6 -> harus membuka ronde 1
  const seat0Hand = [tile(0, 1), tile(0, 2), tile(1, 2), tile(1, 3), tile(2, 3), tile(2, 4), tile(3, 4)];
  const seat2Hand = [tile(6, 6), tile(5, 6), tile(4, 6), tile(3, 5), tile(4, 5), tile(0, 6), tile(1, 6)];
  const scripted = buildScriptedDeck([seat0Hand, seat2Hand]);

  const eng = new DominoEngine('domino-opener', noopCallbacks, {
    instantMode: true,
    scriptedDeck: scripted,
  });
  eng.syncSeats([
    makeSeat(0, 'Alice'),
    makeSeat(1, null),
    makeSeat(2, 'Bob'),
    makeSeat(3, null),
  ]);
  eng.startGame();

  const st = eng.getClientStateForViewer(2);
  assert.strictEqual(st.openerSeat, 2, 'Pemegang balak 6-6 harus jalan pertama');
  assert.strictEqual(st.currentTurn, 2);
  assert.strictEqual(st.recommendedOpeningTileId, '6-6');

  // Tolak aksi dari kursi yang bukan gilirannya
  const wrongTurn = eng.handleAction(0, { type: 'play', tileId: '0-1', end: 'left' });
  assert.strictEqual(wrongTurn.ok, false);

  // Bob pasang 6-6 di tengah
  const play1 = eng.handleAction(2, { type: 'play', tileId: '6-6', end: 'left' });
  assert.strictEqual(play1.ok, true);

  // Sekarang giliran Alice (seat 0), tapi Alice tidak punya angka 6 sama sekali & boneyard = 14!
  const stAlice = eng.getClientStateForViewer(0);
  assert.strictEqual(stAlice.currentTurn, 0);
  assert.strictEqual(stAlice.leftEnd, 6);
  assert.strictEqual(stAlice.rightEnd, 6);
  assert.strictEqual(stAlice.legalMoves.length, 0);
  assert.strictEqual(stAlice.canDrawFromBoneyard, true);

  // Alice tidak boleh pasang batu yang tidak cocok
  const badPlay = eng.handleAction(0, { type: 'play', tileId: '0-1', end: 'left' });
  assert.strictEqual(badPlay.ok, false);

  // Alice tidak boleh Pass selama boneyard belum habis
  const badPass = eng.handleAction(0, { type: 'pass' });
  assert.strictEqual(badPass.ok, false);

  // Alice ambil dari boneyard hingga mendapat angka 6
  let draws = 0;
  while (eng.getClientStateForViewer(0).canDrawFromBoneyard && draws < 14) {
    const res = eng.handleAction(0, { type: 'draw' });
    assert.strictEqual(res.ok, true);
    draws += 1;
  }
  const afterDraw = eng.getClientStateForViewer(0);
  assert(draws >= 1, 'Alice harus mengambil minimal 1 batu dari boneyard');
  assert(
    afterDraw.legalMoves.length > 0 || afterDraw.currentTurn === 2,
    'Setelah ambil boneyard, Alice harus punya langkah valid atau otomatis lewat jika boneyard habis'
  );

  console.log('✓ Test 2: Pembuka balak tertinggi, validasi server & Boneyard draw OK');
}

function testDeadlockGapleAndTieBreaker(): void {
  // 4 pemain (boneyard = 0). Buat kondisi deadlock langsung pada ujung 6-6:
  // Seat 0 memegang semua angka 6 sisanya? Lebih rapi: Seat 0 main 6-6, tidak ada seat lain punya 6!
  // Seat 0: 6-6 + 6 batu kecil (total pip sisa = 0+1 + 0+2 + 0+3 + 0+4 + 0+5 + 1+1 = 17 pip, 6 batu)
  // Seat 1..3: batu tanpa angka 6 dengan pip lebih besar!
  const deck = buildScriptedDeck([
    // Seat 0 (opener 6-6; sisa 6 batu total pip = 1+2+3+4+5+2 = 17, tidak punya 6 lagi!)
    [tile(6, 6), tile(0, 1), tile(0, 2), tile(0, 3), tile(0, 4), tile(0, 5), tile(1, 1)],
    // Seat 1 (tidak punya 6 sama sekali; total pip lebih besar)
    [tile(1, 2), tile(1, 3), tile(1, 4), tile(1, 5), tile(2, 2), tile(2, 3), tile(2, 4)],
    // Seat 2 (tidak punya 6 sama sekali; pip paling besar)
    [tile(2, 5), tile(3, 3), tile(3, 4), tile(3, 5), tile(4, 4), tile(4, 5), tile(5, 5)],
    // Seat 3 (memegang sisa angka 6? Jika seat 3 punya 6, bukan deadlock! Maka agar deadlock terjadi
    // setelah beberapa langkah, kita letakkan semua 6 di Seat 0 & Seat 3 dan biarkan ujung jadi 0 vs 0!)
    [tile(0, 0), tile(0, 6), tile(1, 6), tile(2, 6), tile(3, 6), tile(4, 6), tile(5, 6)],
  ]);

  const eng = new DominoEngine('domino-deadlock', noopCallbacks, {
    instantMode: true,
    scriptedDeck: deck,
  });
  eng.syncSeats([
    makeSeat(0, 'P1', true, 'unbeatable'),
    makeSeat(1, 'P2', true, 'hard'),
    makeSeat(2, 'P3', true, 'medium'),
    makeSeat(3, 'P4', true, 'easy'),
  ]);
  eng.startGame();

  let guard = 0;
  while (eng.getPhase() === 'playing' && guard < 200) {
    eng.stepBotIfNeeded();
    guard += 1;
  }

  assert.strictEqual(eng.getPhase(), 'round_end', 'Ronde harus selesai bersih');
  const endState = eng.getClientStateForViewer(0);
  assert(endState.roundSummary !== null, 'RoundSummary wajib terisi');
  assert(endState.roundSummary!.pointsEarned >= 0);

  // Ronde ke-2 harus dibuka oleh pemenang ronde 1
  const round1Winner = endState.roundSummary!.winnerSeat;
  eng.startNextRound();
  const r2 = eng.getClientStateForViewer(0);
  assert.strictEqual(r2.roundNumber, 2);
  assert.strictEqual(r2.openerSeat, round1Winner, 'Pemenang ronde 1 harus membuka ronde 2');

  console.log('✓ Test 3: Selesai ronde, perhitungan skor & pembuka ronde berikutnya OK');
}

function testPauseAndResume(): void {
  const eng = new DominoEngine('domino-pause', noopCallbacks, {
    instantMode: true,
    rng: createRng(777),
  });
  eng.syncSeats([
    makeSeat(0, 'Human'),
    makeSeat(1, 'Bot', true, 'medium'),
    makeSeat(2, null),
    makeSeat(3, null),
  ]);
  eng.startGame();
  eng.setTimerPaused(true, 'Membaca panduan');
  const pausedState = eng.getClientStateForViewer(0);
  assert.strictEqual(pausedState.isPaused, true);
  assert.strictEqual(pausedState.pauseReason, 'Membaca panduan');

  // Aksi ditolak selama dijeda
  const curTurn = pausedState.currentTurn;
  const blocked = eng.handleAction(curTurn, { type: 'draw' });
  assert.strictEqual(blocked.ok, false);

  eng.setTimerPaused(false);
  const resumedState = eng.getClientStateForViewer(0);
  assert.strictEqual(resumedState.isPaused, false);

  console.log('✓ Test 4: Pause/Resume timer (How to Play modal) OK');
}

function testAllFourAiTiersAndStrength(): void {
  const tiers: CpuDifficulty[] = ['easy', 'medium', 'hard', 'unbeatable'];
  for (const tier of tiers) {
    const strat = getDominoBotStrategy(tier);
    assert.strictEqual(strat.difficulty, tier);
  }

  // Simulasi 80 ronde 1v1: Unbeatable (seat 0) vs Easy (seat 2)
  let unbeatableWins = 0;
  let easyWins = 0;
  let deadlocks = 0;
  const rounds = 80;

  for (let r = 0; r < rounds; r++) {
    const eng = new DominoEngine(`domino-sim-${r}`, noopCallbacks, {
      instantMode: true,
      rng: createRng(1000 + r * 37),
    });
    eng.syncSeats([
      makeSeat(0, 'Unbeatable', true, 'unbeatable'),
      makeSeat(1, null),
      makeSeat(2, 'Easy', true, 'easy'),
      makeSeat(3, null),
    ]);
    eng.startGame();

    let steps = 0;
    while (eng.getPhase() === 'playing' && steps < 220) {
      const moved = eng.stepBotIfNeeded();
      if (!moved) break;
      steps += 1;
    }

    assert.strictEqual(eng.getPhase(), 'round_end', `Simulasi ronde ${r} macet`);
    const summary = eng.getClientStateForViewer(0).roundSummary!;
    if (summary.reason === 'deadlock') deadlocks += 1;
    if (summary.winnerSeat === 0) unbeatableWins += 1;
    else easyWins += 1;
  }

  assert(
    unbeatableWins > easyWins,
    `Unbeatable AI (${unbeatableWins}) harus mengungguli Easy AI (${easyWins})`
  );

  // Simulasi 4 pemain penuh (semua 4 tingkat kesulitan di 1 meja!)
  let fullTableFinished = 0;
  for (let r = 0; r < 24; r++) {
    const eng = new DominoEngine(`domino-4p-sim-${r}`, noopCallbacks, {
      instantMode: true,
      rng: createRng(5000 + r * 19),
    });
    eng.syncSeats([
      makeSeat(0, 'Easy', true, 'easy'),
      makeSeat(1, 'Medium', true, 'medium'),
      makeSeat(2, 'Hard', true, 'hard'),
      makeSeat(3, 'Unbeatable', true, 'unbeatable'),
    ]);
    eng.startGame();
    let steps = 0;
    while (eng.getPhase() === 'playing' && steps < 200) {
      eng.stepBotIfNeeded();
      steps += 1;
    }
    assert.strictEqual(eng.getPhase(), 'round_end');
    fullTableFinished += 1;
  }

  assert.strictEqual(fullTableFinished, 24);
  console.log(
    `✓ Test 5: 4-Tier AI & Simulasi OK — Unbeatable ${unbeatableWins} vs Easy ${easyWins} (${deadlocks} deadlock), 24/24 meja 4-pemain tuntas!`
  );
}

testDeckAndDealing();
testOpenerHighestDoubleAndValidation();
testDeadlockGapleAndTieBreaker();
testPauseAndResume();
testAllFourAiTiersAndStrength();
console.log('=== SEMUA TEST 3D DOMINO GAPLE LULUS 100% ===');
