import assert from 'node:assert/strict';
import {
  CardRank,
  CardSuit,
  CpuDifficulty,
  DEFAULT_CASINO_CHIPS,
  isHiddenCard,
  PlayerBankruptEvent,
  PlayingCard,
  POKER_BIG_BLIND,
  POKER_GAME_ID,
  POKER_SMALL_BLIND,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { CasinoWalletManager } from '../src/core/CasinoWalletManager';
import {
  calculateSidePots,
  encodeCard,
  evaluateCodesFast,
  evaluatePokerHand,
  IPokerDeck,
  PokerEngine,
  settleShowdownPots,
  StandardPokerDeck,
} from '../src/games/poker';

let seq = 0;
function card(rank: CardRank, suit: CardSuit): PlayingCard {
  seq += 1;
  return { id: `t-${seq}-${suit[0]}${rank}`, rank, suit };
}

/** Deck deterministik yang membagikan kartu sesuai antrean lalu fallback ke deck acak */
class ScriptedDeck implements IPokerDeck {
  private queue: PlayingCard[];
  private fallback: StandardPokerDeck;

  constructor(scriptedCards: PlayingCard[]) {
    this.queue = [...scriptedCards];
    this.fallback = new StandardPokerDeck(() => 0.42);
  }

  reset(roundNumber: number): void {
    this.fallback.reset(roundNumber);
  }

  draw(): PlayingCard {
    if (this.queue.length > 0) {
      return this.queue.shift()!;
    }
    return this.fallback.draw();
  }

  remaining(): number {
    return this.queue.length + this.fallback.remaining();
  }
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeHumanSeat(seatIndex: SeatIndex, playerId: string, nickname: string): SeatInfo {
  return {
    seatIndex,
    playerId,
    nickname,
    isBot: false,
    botTakeover: false,
    connected: true,
    score: DEFAULT_CASINO_CHIPS,
  };
}

function makeBotSeat(seatIndex: SeatIndex, difficulty: CpuDifficulty, name?: string): SeatInfo {
  return {
    seatIndex,
    playerId: `bot-${difficulty}-${seatIndex}`,
    nickname: name ?? `CPU-${difficulty.toUpperCase()}-${seatIndex}`,
    isBot: true,
    botDifficulty: difficulty,
    botTakeover: false,
    connected: true,
    score: DEFAULT_CASINO_CHIPS,
  };
}

function testAllTenHandRankings(): void {
  console.log('\n[1/5] Menguji evaluator 10 peringkat tangan Texas Hold\'em Poker (High Card -> Royal Flush)...');

  const hands: Array<{ expected: string; cards: PlayingCard[] }> = [
    {
      expected: 'high_card',
      cards: [
        card('A', 'spades'),
        card('J', 'hearts'),
        card('9', 'diamonds'),
        card('6', 'clubs'),
        card('4', 'spades'),
        card('3', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'pair',
      cards: [
        card('K', 'spades'),
        card('K', 'hearts'),
        card('10', 'diamonds'),
        card('7', 'clubs'),
        card('4', 'spades'),
        card('3', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'two_pair',
      cards: [
        card('Q', 'spades'),
        card('Q', 'hearts'),
        card('8', 'diamonds'),
        card('8', 'clubs'),
        card('A', 'spades'),
        card('4', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'three_of_a_kind',
      cards: [
        card('9', 'spades'),
        card('9', 'hearts'),
        card('9', 'diamonds'),
        card('A', 'clubs'),
        card('K', 'spades'),
        card('4', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'straight',
      // Wheel straight A-2-3-4-5 dari 7 kartu
      cards: [
        card('A', 'spades'),
        card('2', 'hearts'),
        card('3', 'diamonds'),
        card('4', 'clubs'),
        card('5', 'spades'),
        card('K', 'hearts'),
        card('9', 'diamonds'),
      ],
    },
    {
      expected: 'flush',
      cards: [
        card('A', 'hearts'),
        card('J', 'hearts'),
        card('9', 'hearts'),
        card('6', 'hearts'),
        card('2', 'hearts'),
        card('K', 'clubs'),
        card('Q', 'spades'),
      ],
    },
    {
      expected: 'full_house',
      cards: [
        card('J', 'spades'),
        card('J', 'hearts'),
        card('J', 'diamonds'),
        card('7', 'clubs'),
        card('7', 'spades'),
        card('7', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'four_of_a_kind',
      cards: [
        card('10', 'spades'),
        card('10', 'hearts'),
        card('10', 'diamonds'),
        card('10', 'clubs'),
        card('A', 'spades'),
        card('5', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
    {
      expected: 'straight_flush',
      cards: [
        card('9', 'clubs'),
        card('8', 'clubs'),
        card('7', 'clubs'),
        card('6', 'clubs'),
        card('5', 'clubs'),
        card('A', 'hearts'),
        card('K', 'spades'),
      ],
    },
    {
      expected: 'royal_flush',
      cards: [
        card('A', 'spades'),
        card('K', 'spades'),
        card('Q', 'spades'),
        card('J', 'spades'),
        card('10', 'spades'),
        card('3', 'hearts'),
        card('2', 'diamonds'),
      ],
    },
  ];

  let prevScore = -1;
  let prevFast = -1;
  for (const h of hands) {
    const ev = evaluatePokerHand(h.cards);
    const fast = evaluateCodesFast(h.cards.map(encodeCard));
    assert.equal(ev.category, h.expected, `Kategori harus ${h.expected}, dapat ${ev.category}`);
    assert.equal(ev.bestFiveIds.length, 5, 'bestFiveIds wajib 5 kartu');
    assert.equal(ev.score, fast, `Skor fast evaluator harus identik untuk ${h.expected}`);
    assert.ok(ev.score > prevScore, `Skor ${h.expected} harus > kategori sebelumnya`);
    assert.ok(fast > prevFast, `Skor fast ${h.expected} harus > kategori sebelumnya`);
    prevScore = ev.score;
    prevFast = fast;
  }

  // Cek kicker pada One Pair & Straight 6-high mengalahkan Wheel 5-high
  const wheel = evaluatePokerHand([
    card('A', 'spades'),
    card('2', 'hearts'),
    card('3', 'diamonds'),
    card('4', 'clubs'),
    card('5', 'spades'),
  ]);
  const sixHigh = evaluatePokerHand([
    card('6', 'spades'),
    card('2', 'hearts'),
    card('3', 'diamonds'),
    card('4', 'clubs'),
    card('5', 'spades'),
  ]);
  assert.ok(sixHigh.score > wheel.score, 'Straight 6-high harus menang dari Wheel A-2-3-4-5');

  const pairAceKicker = evaluatePokerHand([
    card('10', 'spades'),
    card('10', 'hearts'),
    card('A', 'clubs'),
    card('5', 'diamonds'),
    card('2', 'spades'),
  ]);
  const pairKingKicker = evaluatePokerHand([
    card('10', 'diamonds'),
    card('10', 'clubs'),
    card('K', 'clubs'),
    card('5', 'hearts'),
    card('2', 'hearts'),
  ]);
  assert.ok(pairAceKicker.score > pairKingKicker.score, 'Pair 10 kicker Ace harus menang dari kicker King');

  console.log('  [PASS] Semua 10 peringkat tangan, Wheel straight, kicker, & fast evaluator terverifikasi!');
}

function testSplitPotAndSidePots(): void {
  console.log('\n[2/5] Menguji Split Pot (odd chip clockwise) & Side Pot All-In multi-pemain...');

  // Kasus A: Side Pot 3-pemain + 1 pemain Fold
  // Seat 0 All-In $10 (tangan terkuat: Flush)
  // Seat 1 All-In $25 (tangan ke-2: Two Pair)
  // Seat 2 Call $40 (tangan ke-3: One Pair)
  // Seat 3 Fold setelah pasang $5
  // Total chip di pot = 10 + 25 + 40 + 5 = $80
  // Main Pot: 10*3 + 5(folded) = $35 -> eligible [0,1,2] -> Seat 0 menang $35
  // Side Pot 1: (25-10)*2 = $30 -> eligible [1,2] -> Seat 1 menang $30
  // Side Pot 2 (uncalled/solo): (40-25)*1 = $15 -> eligible [2] -> Seat 2 kembali $15
  const contributors = [
    { seatIndex: 0 as SeatIndex, totalRoundBet: 10, folded: false, inHand: true },
    { seatIndex: 1 as SeatIndex, totalRoundBet: 25, folded: false, inHand: true },
    { seatIndex: 2 as SeatIndex, totalRoundBet: 40, folded: false, inHand: true },
    { seatIndex: 3 as SeatIndex, totalRoundBet: 5, folded: true, inHand: true },
  ];

  const pots = calculateSidePots(contributors);
  assert.equal(pots.length, 3, 'Harus terbentuk 1 Main Pot + 2 Side Pot');
  assert.equal(pots[0].amount, 35);
  assert.deepEqual(pots[0].eligibleSeats, [0, 1, 2]);
  assert.equal(pots[1].amount, 30);
  assert.deepEqual(pots[1].eligibleSeats, [1, 2]);
  assert.equal(pots[2].amount, 15);
  assert.deepEqual(pots[2].eligibleSeats, [2]);

  const evals = new Map([
    [
      0 as SeatIndex,
      evaluatePokerHand([
        card('A', 'hearts'),
        card('J', 'hearts'),
        card('9', 'hearts'),
        card('6', 'hearts'),
        card('2', 'hearts'),
      ]),
    ],
    [
      1 as SeatIndex,
      evaluatePokerHand([
        card('K', 'spades'),
        card('K', 'clubs'),
        card('9', 'diamonds'),
        card('9', 'clubs'),
        card('3', 'spades'),
      ]),
    ],
    [
      2 as SeatIndex,
      evaluatePokerHand([
        card('A', 'clubs'),
        card('A', 'diamonds'),
        card('8', 'spades'),
        card('4', 'clubs'),
        card('2', 'spades'),
      ]),
    ],
  ]);

  const settled = settleShowdownPots(contributors, evals, 0);
  assert.equal(settled.payoutBySeat[0], 35);
  assert.equal(settled.payoutBySeat[1], 30);
  assert.equal(settled.payoutBySeat[2], 15);
  assert.equal(settled.payoutBySeat[3], 0);
  const sumPayouts =
    settled.payoutBySeat[0] +
    settled.payoutBySeat[1] +
    settled.payoutBySeat[2] +
    settled.payoutBySeat[3];
  assert.equal(sumPayouts, 80, 'Konservasi chip harus eksak ($80)');

  // Kasus B: Split Pot dengan Odd Chip (Pot $21 dibagi 2 pemenang seri, Dealer di Seat 0 -> Seat 1 kiri Dealer dapat odd chip $11, Seat 2 dapat $10)
  const splitContributors = [
    { seatIndex: 0 as SeatIndex, totalRoundBet: 1, folded: true, inHand: true },
    { seatIndex: 1 as SeatIndex, totalRoundBet: 10, folded: false, inHand: true },
    { seatIndex: 2 as SeatIndex, totalRoundBet: 10, folded: false, inHand: true },
  ];
  const board = [
    card('A', 'spades'),
    card('K', 'hearts'),
    card('Q', 'diamonds'),
    card('J', 'clubs'),
    card('10', 'spades'),
  ];
  const tieEval1 = evaluatePokerHand([...board, card('2', 'clubs'), card('3', 'diamonds')]);
  const tieEval2 = evaluatePokerHand([...board, card('4', 'hearts'), card('5', 'clubs')]);
  assert.equal(tieEval1.score, tieEval2.score);

  const splitSettled = settleShowdownPots(
    splitContributors,
    new Map([
      [1 as SeatIndex, tieEval1],
      [2 as SeatIndex, tieEval2],
    ]),
    0
  );
  assert.equal(splitSettled.payoutBySeat[1], 11, 'Kursi kiri Dealer (Seat 1) menerima odd chip');
  assert.equal(splitSettled.payoutBySeat[2], 10);
  assert.equal(splitSettled.payoutBySeat[1] + splitSettled.payoutBySeat[2], 21);

  console.log('  [PASS] Side Pot multi-tier & Split Pot dengan aturan Odd Chip terverifikasi 100%!');
}

function testBlindRotation(): void {
  console.log('\n[3/5] Menguji rotasi Dealer (D), Small Blind ($1), & Big Blind ($2) lintas ronde...');

  const engine = new PokerEngine(
    'test-blinds',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    { instantMode: true, rng: makeSeededRng(101) }
  );
  engine.syncSeats([
    makeHumanSeat(0, 'h0', 'P0'),
    makeHumanSeat(1, 'h1', 'P1'),
    makeHumanSeat(2, 'h2', 'P2'),
    makeHumanSeat(3, 'h3', 'P3'),
  ]);

  const expectedRotations: Array<[SeatIndex, SeatIndex, SeatIndex]> = [
    [0, 1, 2],
    [1, 2, 3],
    [2, 3, 0],
    [3, 0, 1],
  ];

  for (let r = 0; r < expectedRotations.length; r++) {
    if (r === 0) engine.startGame();
    else engine.startNextRound();

    const st = engine.getClientStateForViewer(0);
    const [expD, expSB, expBB] = expectedRotations[r];
    assert.equal(st.dealerSeat, expD, `Ronde ${r + 1}: Dealer harus seat ${expD}`);
    assert.equal(st.smallBlindSeat, expSB, `Ronde ${r + 1}: SB harus seat ${expSB}`);
    assert.equal(st.bigBlindSeat, expBB, `Ronde ${r + 1}: BB harus seat ${expBB}`);
    assert.equal(st.seats[expSB].currentStreetBet, POKER_SMALL_BLIND);
    assert.equal(st.seats[expBB].currentStreetBet, POKER_BIG_BLIND);
    assert.equal(st.potTotal, POKER_SMALL_BLIND + POKER_BIG_BLIND);

    // Selesaikan ronde cepat: semua selain BB melakukan fold
    while (engine.getPhase() === 'playing') {
      const cur = engine.getClientStateForViewer(null).activeTurnSeat!;
      const res = engine.handleAction(cur, { type: 'fold' });
      assert.equal(res.ok, true);
    }
    assert.equal(engine.getPhase(), 'round_end');
  }

  engine.destroy();
  console.log('  [PASS] Rotasi Dealer (D), SB ($1), & BB ($2) selama 4 ronde penuh konsisten!');
}

function testWallet40To0TriggersBodyguardAndPrivacy(): void {
  console.log('\n[4/5] Menguji privasi hole cards & integrasi Wallet $40 -> $0 memicu event 2 Bodyguard...');

  const wallet = new CasinoWalletManager();
  const humanId = 'player-vip-test';
  assert.equal(wallet.getBalance(humanId), DEFAULT_CASINO_CHIPS, 'Saldo awal harus $40');

  const bankruptEvents: PlayerBankruptEvent[] = [];

  // Urutan deal 2 pemain (Heads-Up):
  // Seat 0 = Dealer/SB (Human), Seat 1 = BB (Human 2)
  // Pass 1: Seat 0 (2c), Seat 1 (As)
  // Pass 2: Seat 0 (7d), Seat 1 (Ah)
  // Community: Ac, Ad, Ks, Qs, 9h -> Seat 1 Four of a Kind Aces, Seat 0 kalah telak!
  const scripted = new ScriptedDeck([
    card('2', 'clubs'),
    card('A', 'spades'),
    card('7', 'diamonds'),
    card('A', 'hearts'),
    card('A', 'clubs'),
    card('A', 'diamonds'),
    card('K', 'spades'),
    card('Q', 'spades'),
    card('9', 'hearts'),
  ]);

  const engine = new PokerEngine(
    'poker-table-1',
    {
      onStateChange: () => {},
      onSystemMessage: () => {},
      getPlayerChips: (pid) => wallet.getBalance(pid),
      setPlayerChips: (pid, chips) => {
        wallet.setBalance(pid, chips);
      },
      onPlayerBankrupt: (evt) => {
        bankruptEvents.push(evt);
      },
    },
    { instantMode: true, deck: scripted }
  );

  engine.syncSeats([
    makeHumanSeat(0, humanId, 'BudiVIP'),
    makeHumanSeat(1, 'player-rival', 'RivalPro'),
  ]);
  engine.startGame();

  // Cek privasi: Seat 0 melihat kartunya sendiri, tetapi kartu Seat 1 wajib tersembunyi!
  const view0 = engine.getClientStateForViewer(0);
  const view1 = engine.getClientStateForViewer(1);
  assert.equal(isHiddenCard(view0.seats[0].cards[0]), false, 'Pemain melihat kartu sendiri');
  assert.equal(isHiddenCard(view0.seats[1].cards[0]), true, 'Kartu lawan WAJIB hidden sebelum showdown');
  assert.equal('rank' in view0.seats[1].cards[0], false, 'Rank kartu lawan tidak boleh bocor');
  assert.equal(isHiddenCard(view1.seats[0].cards[0]), true, 'Kartu Seat 0 wajib hidden bagi Seat 1');

  // Seat 0 (SB, punya $39 sisa) langsung ALL-IN semua $40!
  assert.equal(view0.activeTurnSeat, 0);
  const allInRes = engine.handleAction(0, { type: 'all_in' });
  assert.equal(allInRes.ok, true);
  assert.equal(wallet.getBalance(humanId), 0, 'Saldo wallet setelah All-In $40 harus $0');

  // Seat 1 Call All-In -> otomatis runout Flop/Turn/River -> Showdown!
  const callRes = engine.handleAction(1, { type: 'call' });
  assert.equal(callRes.ok, true);

  const endState = engine.getClientStateForViewer(0);
  assert.equal(endState.phase, 'round_end');
  assert.equal(endState.communityCards.length, 5);
  assert.equal(endState.seats[0].chips, 0);
  assert.equal(endState.seats[1].chips, 80);
  assert.equal(wallet.getBalance(humanId), 0);
  assert.equal(wallet.getBalance('player-rival'), 80);

  // Event Bodyguard (onPlayerBankrupt) wajib terpicu otomatis tepat 1 kali untuk BudiVIP!
  assert.equal(bankruptEvents.length, 1, 'onPlayerBankrupt wajib dipanggil saat saldo jatuh ke $0');
  assert.equal(bankruptEvents[0].playerId, humanId);
  assert.equal(bankruptEvents[0].gameId, POKER_GAME_ID);
  assert.equal(bankruptEvents[0].balance, 0);
  assert.equal(bankruptEvents[0].seatIndex, 0);

  engine.destroy();
  console.log('  [PASS] Privasi hole cards ketat & saldo $40 -> $0 otomatis memicu onPlayerBankrupt (2 Bodyguard)!');
}

function test50RoundsUnbeatableVsEasySimulation(): void {
  console.log('\n[5/5] Menjalankan simulasi 50 ronde CPU Unbeatable vs Easy (verifikasi stabilitas & profit)...');

  const rng = makeSeededRng(20260401);
  const INITIAL_BANKROLL = 400; // Cukup dalam agar 50 ronde berjalan tanpa rebuy

  const engine = new PokerEngine(
    'sim-50-rounds',
    { onStateChange: () => {}, onSystemMessage: () => {} },
    {
      instantMode: true,
      initialBotChips: INITIAL_BANKROLL,
      autoRebuyBots: false,
      rng,
    }
  );

  // 2 kursi Unbeatable (0, 2) vs 2 kursi Easy (1, 3) berselang-seling posisi
  engine.syncSeats([
    makeBotSeat(0, 'unbeatable', 'Unbeatable-A'),
    makeBotSeat(1, 'easy', 'Easy-A'),
    makeBotSeat(2, 'unbeatable', 'Unbeatable-B'),
    makeBotSeat(3, 'easy', 'Easy-B'),
  ]);

  let completedRounds = 0;
  for (let round = 1; round <= 50; round++) {
    if (!engine.canStart()) break;
    if (round === 1) engine.startGame();
    else engine.startNextRound();

    const st = engine.getClientStateForViewer(null);
    assert.equal(st.phase, 'round_end', `Ronde #${round} harus selesai tuntas tanpa deadlock`);

    // Pastikan total chip di meja selalu eksak = 4 * INITIAL_BANKROLL (konservasi chip 100%)
    const totalChips = st.seats.reduce((acc, s) => acc + s.chips, 0);
    assert.equal(
      totalChips,
      INITIAL_BANKROLL * 4,
      `Konservasi chip gagal pada ronde #${round}: total=${totalChips}`
    );
    completedRounds += 1;
  }

  const finalState = engine.getClientStateForViewer(null);
  const unbeatableTotal = finalState.seats[0].chips + finalState.seats[2].chips;
  const easyTotal = finalState.seats[1].chips + finalState.seats[3].chips;
  const unbeatableNet = unbeatableTotal - INITIAL_BANKROLL * 2;
  const easyNet = easyTotal - INITIAL_BANKROLL * 2;

  assert.equal(completedRounds, 50, 'Simulasi harus menyelesaikan seluruh 50 ronde');
  assert.ok(
    unbeatableTotal > easyTotal,
    `CPU Unbeatable ($${unbeatableTotal}) harus mengungguli CPU Easy ($${easyTotal}) setelah 50 ronde!`
  );

  engine.destroy();
  console.log(
    `  [PASS] 50 ronde tuntas tanpa error! Unbeatable: $${unbeatableTotal} (${unbeatableNet >= 0 ? '+' : ''}$${unbeatableNet}) vs Easy: $${easyTotal} (${easyNet >= 0 ? '+' : ''}$${easyNet})`
  );
}

function main(): void {
  console.log('=== Automated Verification Suite: 3D Texas Hold\'em Poker ===');
  testAllTenHandRankings();
  testSplitPotAndSidePots();
  testBlindRotation();
  testWallet40To0TriggersBodyguardAndPrivacy();
  test50RoundsUnbeatableVsEasySimulation();
  console.log('\nALL POKER TESTS PASSED!\n');
}

main();
