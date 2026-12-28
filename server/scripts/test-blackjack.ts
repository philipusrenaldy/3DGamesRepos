import assert from 'node:assert/strict';
import {
  BLACKJACK_CUT_CARD_REMAINING,
  BLACKJACK_INITIAL_CHIPS,
  BLACKJACK_SHOE_SIZE,
  CardRank,
  CardSuit,
  CpuDifficulty,
  isHiddenCard,
  PlayingCard,
  SeatInfo,
} from '@3dgames/shared';
import { BlackjackEngine } from '../src/games/blackjack/BlackjackEngine';
import { BlackjackShoe, evaluateBlackjackHand } from '../src/games/blackjack/deck';
import { getBlackjackBotStrategy } from '../src/games/blackjack/ai';

let cardSeq = 0;
function makeCard(rank: CardRank, suit: CardSuit = 'spades'): PlayingCard {
  cardSeq += 1;
  return { id: `test-${cardSeq}-${suit[0]}${rank}`, rank, suit };
}

/**
 * Shoe deterministik untuk menyuntik urutan kartu persis pada pengujian aturan (Ace, Split, Double, S17, 3:2).
 */
class ScriptedShoe extends BlackjackShoe {
  private queue: PlayingCard[];

  constructor(scriptedTopCards: PlayingCard[]) {
    super();
    this.queue = [...scriptedTopCards];
  }

  override draw(countPublicly = true): PlayingCard {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      if (countPublicly) {
        this.recordRevealedCard(next);
      }
      return next;
    }
    return super.draw(countPublicly);
  }
}

function makeHumanSeat(seatIndex: 0 | 1 | 2 | 3, nickname = 'Tester'): SeatInfo {
  return {
    seatIndex,
    playerId: `p-${seatIndex}`,
    nickname,
    isBot: false,
    botTakeover: false,
    connected: true,
    score: BLACKJACK_INITIAL_CHIPS,
  };
}

function makeBotSeat(seatIndex: 0 | 1 | 2 | 3, difficulty: CpuDifficulty): SeatInfo {
  return {
    seatIndex,
    playerId: `cpu-${difficulty}-${seatIndex}`,
    nickname: `CPU-${difficulty.toUpperCase()}`,
    isBot: true,
    botDifficulty: difficulty,
    botTakeover: false,
    connected: true,
    score: BLACKJACK_INITIAL_CHIPS,
  };
}

function testAceEvaluation(): void {
  console.log('\n[1/7] Menguji perhitungan Ace (1/11), Soft/Hard Totals, Bust & Natural Blackjack...');

  const bj = evaluateBlackjackHand([makeCard('A', 'spades'), makeCard('K', 'hearts')]);
  assert.equal(bj.total, 21);
  assert.equal(bj.isSoft, true);
  assert.equal(bj.isBlackjack, true);
  assert.equal(bj.isBust, false);

  // Split Ace + King adalah 21 biasa, BUKAN Natural Blackjack 3:2
  const split21 = evaluateBlackjackHand([makeCard('A', 'spades'), makeCard('K', 'hearts')], true);
  assert.equal(split21.total, 21);
  assert.equal(split21.isBlackjack, false);

  const soft17 = evaluateBlackjackHand([makeCard('A'), makeCard('6')]);
  assert.equal(soft17.total, 17);
  assert.equal(soft17.isSoft, true);

  // Ace jatuh dari 11 ke 1 saat ditambah 10 -> Hard 17
  const hard17 = evaluateBlackjackHand([makeCard('A'), makeCard('6'), makeCard('10')]);
  assert.equal(hard17.total, 17);
  assert.equal(hard17.isSoft, false);
  assert.equal(hard17.isBust, false);

  // Multi-Ace: A + A = Soft 12; A + A + 9 = Soft 21; A + A + 9 + A = Hard 12
  const pairAces = evaluateBlackjackHand([makeCard('A', 'spades'), makeCard('A', 'hearts')]);
  assert.equal(pairAces.total, 12);
  assert.equal(pairAces.isSoft, true);

  const tripleAce = evaluateBlackjackHand([
    makeCard('A', 'spades'),
    makeCard('A', 'hearts'),
    makeCard('9', 'clubs'),
    makeCard('A', 'diamonds'),
  ]);
  assert.equal(tripleAce.total, 12);
  assert.equal(tripleAce.isSoft, false);
  assert.equal(tripleAce.isBust, false);

  const bust = evaluateBlackjackHand([makeCard('A'), makeCard('5'), makeCard('7'), makeCard('10')]);
  assert.equal(bust.total, 23);
  assert.equal(bust.isBust, true);

  console.log('  [PASS] Seluruh kasus Ace (1/11), Soft/Hard, dan Natural Blackjack lolos!');
}

function testHoleCardPrivacyAndNaturalBlackjack3to2(): void {
  console.log('\n[2/7] Menguji privasi Hole Card Dealer, Pembayaran 3:2, & Dealer Stand on Soft 17...');

  // Urutan deal 1 pemain: P1 -> D1(up) -> P2 -> D2(hole)
  // Test A: Pemain dapat 10 + 8 (18) vs Dealer A + 6 (Soft 17)
  const shoeS17 = new ScriptedShoe([
    makeCard('10', 'clubs'),   // P1
    makeCard('A', 'spades'),   // D1 (upcard)
    makeCard('8', 'diamonds'), // P2
    makeCard('6', 'hearts'),   // D2 (hole card — harus tersembunyi sebelum giliran Dealer!)
    makeCard('K', 'clubs'),    // Kartu cadangan bila dealer salah hit di Soft 17
  ]);

  const engineS17 = new BlackjackEngine(
    'test-s17',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, shoe: shoeS17 }
  );
  engineS17.syncSeats([makeHumanSeat(0, 'Alice')]);
  engineS17.startGame();

  assert.equal(engineS17.handleAction(0, { type: 'place_bet', amount: 100 }).ok, true);
  assert.equal(engineS17.handleAction(0, { type: 'confirm_bet' }).ok, true);

  const midState = engineS17.getClientStateForViewer(0);
  assert.equal(midState.subPhase, 'player_turn');
  assert.equal(midState.dealer.holeRevealed, false, 'Hole card belum boleh dibuka saat giliran pemain');
  assert.equal(isHiddenCard(midState.dealer.cards[1]), true, 'Kartu ke-2 Dealer wajib berupa HiddenPlayingCard');
  assert.equal('rank' in midState.dealer.cards[1], false, 'Rank hole card tidak boleh bocor ke client');
  assert.equal(midState.dealer.visibleTotal, 11, 'Total terlihat Dealer hanya berasal dari upcard (As = 11)');

  // Pemain Stand di 18 -> Dealer buka 6 (Soft 17) dan WAJIB Stand (tidak menarik K!)
  assert.equal(engineS17.handleAction(0, { type: 'stand' }).ok, true);
  const endS17 = engineS17.getClientStateForViewer(0);
  assert.equal(endS17.subPhase, 'round_end');
  assert.equal(endS17.dealer.holeRevealed, true);
  assert.equal(endS17.dealer.cards.length, 2, 'Dealer WAJIB Stand pada Soft 17 (tidak boleh menarik kartu ke-3)');
  assert.equal(endS17.dealer.visibleTotal, 17);
  assert.equal(endS17.seats[0].hands[0].outcome, 'win');
  assert.equal(endS17.seats[0].chips, 1100, 'Menang 1:1 dengan bet 100 -> saldo 1100');
  engineS17.destroy();

  // Test B: Natural Blackjack 3:2 -> bet 100 menghasilkan profit +150 (total saldo 1150)
  const shoeBJ = new ScriptedShoe([
    makeCard('A', 'spades'),   // P1
    makeCard('9', 'clubs'),    // D1
    makeCard('K', 'hearts'),   // P2 -> Natural Blackjack!
    makeCard('8', 'diamonds'), // D2 -> Dealer 17
  ]);

  const engineBJ = new BlackjackEngine(
    'test-bj32',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, shoe: shoeBJ }
  );
  engineBJ.syncSeats([makeHumanSeat(0, 'Bob')]);
  engineBJ.startGame();
  assert.equal(engineBJ.handleAction(0, { type: 'place_bet', amount: 100 }).ok, true);
  assert.equal(engineBJ.handleAction(0, { type: 'confirm_bet' }).ok, true);

  const endBJ = engineBJ.getClientStateForViewer(0);
  assert.equal(endBJ.subPhase, 'round_end');
  assert.equal(endBJ.seats[0].hands[0].isBlackjack, true);
  assert.equal(endBJ.seats[0].hands[0].outcome, 'blackjack');
  assert.equal(endBJ.seats[0].hands[0].payout, 250, 'Pembayaran Blackjack 3:2 atas bet 100 harus 250');
  assert.equal(endBJ.seats[0].hands[0].netProfit, 150, 'Profit bersih Blackjack 3:2 harus +150');
  assert.equal(endBJ.seats[0].chips, 1150, 'Saldo akhir harus 1150');
  engineBJ.destroy();

  console.log('  [PASS] Privasi hole card, Dealer S17, dan pembayaran Blackjack 3:2 terverifikasi!');
}

function testDoubleDownAndSplit(): void {
  console.log('\n[3/7] Menguji mekanisme Double Down dan Split (kartu kembar)...');

  // Test Double Down: Player 6 + 5 (11), Double bet 50 -> 100, tarik 10 -> 21, kalahkan Dealer 18
  const shoeDouble = new ScriptedShoe([
    makeCard('6', 'spades'),   // P1
    makeCard('10', 'clubs'),   // D1
    makeCard('5', 'hearts'),   // P2
    makeCard('8', 'diamonds'), // D2 (18)
    makeCard('10', 'hearts'),  // P3 (Double card -> 21)
  ]);

  const engineDouble = new BlackjackEngine(
    'test-double',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, shoe: shoeDouble }
  );
  engineDouble.syncSeats([makeHumanSeat(0, 'Doubler')]);
  engineDouble.startGame();
  assert.equal(engineDouble.handleAction(0, { type: 'place_bet', amount: 50 }).ok, true);
  assert.equal(engineDouble.handleAction(0, { type: 'confirm_bet' }).ok, true);

  const beforeDouble = engineDouble.getClientStateForViewer(0);
  assert.equal(beforeDouble.availableActions.canDouble, true);
  assert.equal(beforeDouble.availableActions.canSplit, false);

  assert.equal(engineDouble.handleAction(0, { type: 'double' }).ok, true);
  const afterDouble = engineDouble.getClientStateForViewer(0);
  assert.equal(afterDouble.subPhase, 'round_end');
  assert.equal(afterDouble.seats[0].hands[0].bet, 100);
  assert.equal(afterDouble.seats[0].hands[0].isDoubled, true);
  assert.equal(afterDouble.seats[0].hands[0].total, 21);
  assert.equal(afterDouble.seats[0].hands[0].outcome, 'win');
  assert.equal(afterDouble.seats[0].chips, 1100, 'Double Down 50->100 menang -> saldo 1100');
  engineDouble.destroy();

  // Test Split: Player 8 + 8, bet 40 -> Split menjadi 2 tangan (masing-masing bet 40)
  // Hand 1 mendapat Q (18 -> Stand -> Menang vs Dealer 17), Hand 2 mendapat 7 (15) lalu Hit 5 (20 -> Stand -> Menang!)
  const shoeSplit = new ScriptedShoe([
    makeCard('8', 'spades'),   // P1
    makeCard('9', 'clubs'),    // D1
    makeCard('8', 'hearts'),   // P2 (pair 8-8)
    makeCard('8', 'diamonds'), // D2 (17)
    makeCard('Q', 'spades'),   // Hand 1 card 2 -> 18
    makeCard('7', 'clubs'),    // Hand 2 card 2 -> 15
    makeCard('5', 'hearts'),   // Hand 2 Hit -> 20
  ]);

  const engineSplit = new BlackjackEngine(
    'test-split',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, shoe: shoeSplit }
  );
  engineSplit.syncSeats([makeHumanSeat(0, 'Splitter')]);
  engineSplit.startGame();
  assert.equal(engineSplit.handleAction(0, { type: 'place_bet', amount: 40 }).ok, true);
  assert.equal(engineSplit.handleAction(0, { type: 'confirm_bet' }).ok, true);

  const beforeSplit = engineSplit.getClientStateForViewer(0);
  assert.equal(beforeSplit.availableActions.canSplit, true, 'Pair 8-8 harus mengaktifkan Split');

  assert.equal(engineSplit.handleAction(0, { type: 'split' }).ok, true);
  const midSplit = engineSplit.getClientStateForViewer(0);
  assert.equal(midSplit.seats[0].hands.length, 2, 'Harus terbentuk 2 tangan terpisah');
  assert.equal(midSplit.seats[0].chips, 920, 'Saldo harus terpotong 2x40 = 80 chip');
  assert.equal(midSplit.activeHandIndex, 0);

  // Stand Hand 1 (18)
  assert.equal(engineSplit.handleAction(0, { type: 'stand' }).ok, true);
  const hand2State = engineSplit.getClientStateForViewer(0);
  assert.equal(hand2State.activeHandIndex, 1, 'Giliran harus berpindah ke Tangan 2');

  // Hit lalu Stand Hand 2 (15 + 5 = 20)
  assert.equal(engineSplit.handleAction(0, { type: 'hit' }).ok, true);
  assert.equal(engineSplit.handleAction(0, { type: 'stand' }).ok, true);

  const afterSplit = engineSplit.getClientStateForViewer(0);
  assert.equal(afterSplit.subPhase, 'round_end');
  assert.equal(afterSplit.seats[0].hands[0].outcome, 'win');
  assert.equal(afterSplit.seats[0].hands[1].outcome, 'win');
  assert.equal(afterSplit.seats[0].chips, 1080, 'Kedua tangan Split menang (40+40) -> saldo 1080');
  engineSplit.destroy();

  console.log('  [PASS] Double Down dan Split 2 tangan bekerja akurat!');
}

function testShoeReshuffleAtCutCard(): void {
  console.log('\n[4/7] Menguji Shoe 6 Deck (312 kartu) & kocok ulang otomatis saat Cut Card tercapai...');

  const shoe = new BlackjackShoe();
  assert.equal(shoe.totalCards, BLACKJACK_SHOE_SIZE);
  assert.equal(shoe.remaining, 312);

  // Tarik kartu hingga tepat menyentuh cut card
  const toDraw = 312 - BLACKJACK_CUT_CARD_REMAINING;
  for (let i = 0; i < toDraw; i++) {
    shoe.draw(true);
  }
  assert.equal(shoe.remaining, BLACKJACK_CUT_CARD_REMAINING);
  assert.equal(shoe.needsReshuffle(), true, 'Cut card harus terpicu saat sisa <= 78 kartu');

  const engine = new BlackjackEngine(
    'test-shoe',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, shoe }
  );
  engine.syncSeats([makeHumanSeat(0, 'Shuffler')]);
  engine.startGame();

  const state = engine.getClientStateForViewer(0);
  assert.equal(state.reshuffleNotice, true, 'reshuffleNotice harus aktif saat shoe dikocok ulang');
  assert.equal(state.shoeRemaining, 312, 'Shoe harus kembali penuh 312 kartu setelah kocok ulang');
  assert.equal(state.runningCount, 0, 'Hi-Lo runningCount harus reset ke 0 setelah kocok ulang');
  engine.destroy();

  console.log('  [PASS] Shoe 312 kartu & kocok ulang otomatis Cut Card terverifikasi!');
}

function testTimerPauseForHowToPlay(): void {
  console.log('\n[5/7] Menguji jeda timer saat panduan Cara Bermain terbuka...');

  const engine = new BlackjackEngine(
    'test-pause',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: false }
  );
  engine.syncSeats([makeHumanSeat(0, 'Reader')]);
  engine.startGame();

  engine.setTimerPaused(true, 'Membaca panduan Cara Bermain');
  const pausedState = engine.getClientStateForViewer(0);
  assert.equal(pausedState.isPaused, true);
  assert.equal(pausedState.turnDeadlineAt, null);

  const blocked = engine.handleAction(0, { type: 'place_bet', amount: 20 });
  assert.equal(blocked.ok, false, 'Aksi harus ditolak saat timer dijeda');

  engine.setTimerPaused(false);
  const resumed = engine.getClientStateForViewer(0);
  assert.equal(resumed.isPaused, false);
  assert.ok(resumed.turnDeadlineAt !== null);
  assert.equal(engine.handleAction(0, { type: 'place_bet', amount: 20 }).ok, true);

  engine.destroy();
  console.log('  [PASS] Jeda & lanjut timer HowToPlayModal berfungsi presisi!');
}

function testAiStrategyRulesAndCardCounting(): void {
  console.log('\n[6/7] Menguji Basic Strategy (Hard) & Hi-Lo Card Counting (Unbeatable)...');

  const hard = getBlackjackBotStrategy('hard');
  const unbeatable = getBlackjackBotStrategy('unbeatable');

  // Hard Basic Strategy checks:
  // 1. 16 vs 10 -> Hit
  assert.equal(
    hard.decideAction({
      handCards: [makeCard('10'), makeCard('6')],
      total: 16,
      isSoft: false,
      isSplitHand: false,
      dealerUpcard: makeCard('10'),
      canDouble: true,
      canSplit: false,
      chips: 1000,
      runningCount: 0,
      trueCount: 0,
    }),
    'hit'
  );
  // 2. Soft 18 (A+7) vs 6 -> Double
  assert.equal(
    hard.decideAction({
      handCards: [makeCard('A'), makeCard('7')],
      total: 18,
      isSoft: true,
      isSplitHand: false,
      dealerUpcard: makeCard('6'),
      canDouble: true,
      canSplit: false,
      chips: 1000,
      runningCount: 0,
      trueCount: 0,
    }),
    'double'
  );
  // 3. Pair 8-8 vs 10 -> Split
  assert.equal(
    hard.decideAction({
      handCards: [makeCard('8', 'spades'), makeCard('8', 'hearts')],
      total: 16,
      isSoft: false,
      isSplitHand: false,
      dealerUpcard: makeCard('10'),
      canDouble: true,
      canSplit: true,
      chips: 1000,
      runningCount: 0,
      trueCount: 0,
    }),
    'split'
  );

  // Unbeatable Hi-Lo Illustrious 18 Deviation:
  // 16 vs 10 pada True Count +2 -> Stand (deviasi dari Basic Strategy Hit!)
  assert.equal(
    unbeatable.decideAction({
      handCards: [makeCard('10'), makeCard('6')],
      total: 16,
      isSoft: false,
      isSplitHand: false,
      dealerUpcard: makeCard('10'),
      canDouble: true,
      canSplit: false,
      chips: 1000,
      runningCount: 8,
      trueCount: 2.0,
    }),
    'stand',
    'Unbeatable wajib Stand pada 16 vs 10 saat True Count >= 0'
  );

  // Unbeatable Hi-Lo Bet Spread:
  const betNeg = unbeatable.decideBet({
    chips: 1000,
    minBet: 10,
    maxBet: 500,
    runningCount: -6,
    trueCount: -1.5,
    shoeRemaining: 208,
  });
  const betPos = unbeatable.decideBet({
    chips: 1000,
    minBet: 10,
    maxBet: 500,
    runningCount: 16,
    trueCount: 4.0,
    shoeRemaining: 208,
  });
  assert.equal(betNeg, 10, 'Saat TC negatif, Unbeatable wajib bertaruh minimum (10)');
  assert.ok(betPos >= 100, `Saat TC +4, Unbeatable wajib menaikkan taruhan secara signifikan (didapat ${betPos})`);

  console.log(`  [PASS] Basic Strategy & Hi-Lo Card Counting (Bet TC -1.5 = ${betNeg}, TC +4 = ${betPos}) terverifikasi!`);
}

function run100RoundSimulation(): void {
  console.log('\n[7/7] Menjalankan Simulasi 100 Ronde Blackjack (4 Level CPU di 1 Meja + Benchmark Performa)...');

  let reshuffleCount = 0;
  let splitObserved = 0;
  let doubleObserved = 0;
  let blackjackObserved = 0;

  const engine = new BlackjackEngine(
    'sim-100-rounds',
    {
      onStateChange: () => {},
      onSystemMessage: (msg) => {
        if (msg.includes('dikocok ulang')) reshuffleCount += 1;
      },
    },
    { instantMode: true, initialChips: 2000 }
  );

  const seats: SeatInfo[] = [
    makeBotSeat(0, 'easy'),
    makeBotSeat(1, 'medium'),
    makeBotSeat(2, 'hard'),
    makeBotSeat(3, 'unbeatable'),
  ];
  engine.syncSeats(seats);

  const ROUNDS = 100;
  for (let r = 1; r <= ROUNDS; r++) {
    if (r === 1) {
      engine.startGame();
    } else {
      engine.startNextRound();
    }

    const st = engine.getClientStateForViewer(null);
    assert.equal(st.subPhase, 'round_end', `Ronde #${r} harus selesai bersih ke round_end`);
    assert.equal(st.dealer.holeRevealed, true, `Hole card Dealer harus terbuka pada akhir ronde #${r}`);

    for (const s of st.seats) {
      if (s.hands.length > 1) splitObserved += 1;
      for (const h of s.hands) {
        if (h.isDoubled) doubleObserved += 1;
        if (h.isBlackjack) blackjackObserved += 1;
      }
    }
  }

  const finalState = engine.getClientStateForViewer(null);
  console.log(`  Selesai ${ROUNDS} ronde tanpa error!`);
  console.log(
    `  Statistik meja: Reshuffle=${reshuffleCount}x | Split=${splitObserved}x | DoubleDown=${doubleObserved}x | Natural BJ=${blackjackObserved}x`
  );
  console.log('  Ringkasan Performa 100 Ronde per Level CPU:');
  for (const seat of finalState.seats) {
    const winRate = ((seat.roundsWon / Math.max(1, seat.roundsPlayed)) * 100).toFixed(1);
    const profitSign = seat.netSessionProfit >= 0 ? '+' : '';
    console.log(
      `    - ${seat.nickname?.padEnd(14)} | Chip: ${String(seat.chips).padStart(5)} | Net: ${(profitSign + seat.netSessionProfit).padStart(6)} | Menang: ${seat.roundsWon}/${seat.roundsPlayed} (${winRate}%) | Rebuy: ${seat.rebuyCount}`
    );
  }

  assert.ok(reshuffleCount >= 3, `Dalam 100 ronde 4 pemain, shoe 6-deck harus kocok ulang minimal 3x (didapat ${reshuffleCount})`);
  assert.ok(doubleObserved > 0, 'Simulasi 100 ronde harus mengeksekusi aksi Double Down');
  assert.ok(splitObserved > 0, 'Simulasi 100 ronde harus mengeksekusi aksi Split');
  engine.destroy();

  // Benchmark multi-shoe (1.000 ronde per tier) untuk memverifikasi keunggulan statistik jangka panjang
  // Easy < Medium < Hard <= Unbeatable (mengurangi varians 100 ronde)
  const benchEngine = new BlackjackEngine(
    'sim-bench-1000',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, initialChips: 50_000 }
  );
  benchEngine.syncSeats(seats);
  for (let r = 1; r <= 1000; r++) {
    if (r === 1) benchEngine.startGame();
    else benchEngine.startNextRound();
  }
  const benchState = benchEngine.getClientStateForViewer(null);
  console.log('  Benchmark Konsistensi 1.000 Ronde (Net Profit):');
  for (const seat of benchState.seats) {
    const sign = seat.netSessionProfit >= 0 ? '+' : '';
    console.log(`    - ${seat.nickname?.padEnd(14)} | Net: ${sign}${seat.netSessionProfit}`);
  }
  const easyNet = benchState.seats[0].netSessionProfit;
  const hardNet = benchState.seats[2].netSessionProfit;
  const unbeatableNet = benchState.seats[3].netSessionProfit;
  assert.ok(
    hardNet > easyNet,
    `Hard Basic Strategy (${hardNet}) harus mengungguli Easy acak (${easyNet}) dalam 1.000 ronde`
  );
  assert.ok(
    unbeatableNet > easyNet,
    `Unbeatable Hi-Lo (${unbeatableNet}) harus mengungguli Easy acak (${easyNet}) dalam 1.000 ronde`
  );
  benchEngine.destroy();

  console.log('  [PASS] Simulasi 100 ronde & benchmark 4-tier CPU lolos sempurna!');
}

async function main(): Promise<void> {
  console.log('=== 3DGamesRepos: Automated Tests & 100-Round Simulation — 3D Blackjack ===');
  testAceEvaluation();
  testHoleCardPrivacyAndNaturalBlackjack3to2();
  testDoubleDownAndSplit();
  testShoeReshuffleAtCutCard();
  testTimerPauseForHowToPlay();
  testAiStrategyRulesAndCardCounting();
  run100RoundSimulation();
  console.log('\n[ALL BLACKJACK TESTS & SIMULATIONS PASSED]');
}

main().catch((err) => {
  console.error('\n[BLACKJACK TEST FAILED]', err);
  process.exit(1);
});
