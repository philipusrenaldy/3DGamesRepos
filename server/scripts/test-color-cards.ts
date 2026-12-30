import assert from 'node:assert/strict';
import {
  COLOR_CARD_COLORS,
  COLOR_CARDS_DECK_SIZE,
  COLOR_CARDS_GAME_ID,
  COLOR_CARDS_INITIAL_HAND_SIZE,
  ColorCard,
  createColorCardsDeck,
  EngineCallbacks,
  ResortAnnouncementInput,
  SeatIndex,
  SeatInfo,
} from '@3dgames/shared';
import { ColorCardsEngine } from '../src/games/color-cards';

function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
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
  const byIdx = new Map(configs.map((c) => [c.seatIndex, c]));
  return ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
    const cfg = byIdx.get(seatIndex);
    return {
      seatIndex,
      playerId: cfg ? `p-${seatIndex}` : null,
      nickname: cfg ? cfg.nickname : null,
      isBot: Boolean(cfg?.isBot),
      botDifficulty: cfg?.botDifficulty,
      botTakeover: false,
      connected: Boolean(cfg),
    };
  });
}

function buildScriptedDeck(
  seatHands: ColorCard[][],
  starter: ColorCard,
  drawPilePrefix: ColorCard[] = []
): ColorCard[] {
  const full = createColorCardsDeck();
  const used = new Set<string>();
  const ordered: ColorCard[] = [];

  const take = (target: ColorCard) => {
    const found = full.find(
      (c) => !used.has(c.id) && c.color === target.color && c.value === target.value
    );
    assert.ok(found, `Scripted card ${target.color}/${target.value} not available in 108 deck`);
    used.add(found.id);
    ordered.push(found);
    return found;
  };

  for (const hand of seatHands) {
    assert.equal(hand.length, COLOR_CARDS_INITIAL_HAND_SIZE);
    for (const c of hand) take(c);
  }
  take(starter);
  for (const c of drawPilePrefix) take(c);

  for (const c of full) {
    if (!used.has(c.id)) {
      used.add(c.id);
      ordered.push(c);
    }
  }
  assert.equal(ordered.length, COLOR_CARDS_DECK_SIZE);
  return ordered;
}

const c = (color: ColorCard['color'], value: ColorCard['value']): ColorCard => ({
  id: `${color}_${value}`,
  color,
  value,
});

function createTestCallbacks(announcements: ResortAnnouncementInput[]): EngineCallbacks {
  return {
    onStateChange: () => {},
    onSystemMessage: () => {},
    onResortAnnouncement: (ev) => announcements.push(ev),
  };
}

function testDeck108Validation() {
  const deck = createColorCardsDeck();
  assert.equal(deck.length, 108, 'Deck must have exactly 108 cards');

  const uniqueIds = new Set(deck.map((card) => card.id));
  assert.equal(uniqueIds.size, 108, 'All 108 card IDs must be unique');

  for (const color of COLOR_CARD_COLORS) {
    const ofColor = deck.filter((card) => card.color === color);
    assert.equal(ofColor.length, 25, `Color ${color} must have 25 cards`);
    assert.equal(ofColor.filter((x) => x.value === '0').length, 1, `${color} must have 1 zero`);
    for (let n = 1; n <= 9; n++) {
      assert.equal(
        ofColor.filter((x) => x.value === String(n)).length,
        2,
        `${color} must have 2 copies of ${n}`
      );
    }
    assert.equal(ofColor.filter((x) => x.value === 'skip').length, 2);
    assert.equal(ofColor.filter((x) => x.value === 'reverse').length, 2);
    assert.equal(ofColor.filter((x) => x.value === 'draw2').length, 2);
  }

  assert.equal(deck.filter((x) => x.value === 'wild').length, 4, 'Must have 4 Wild cards');
  assert.equal(deck.filter((x) => x.value === 'wild4').length, 4, 'Must have 4 Wild +4 cards');
  console.log('✓ 1. Validasi dek 108 kartu (4 warna 0–9, Skip, Reverse, +2, Wild, Wild +4)');
}

function testInitialDealAndPrivacy() {
  const announcements: ResortAnnouncementInput[] = [];
  const engine = new ColorCardsEngine('cc-privacy', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(101),
  });
  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'A' },
      { seatIndex: 1, nickname: 'B' },
      { seatIndex: 2, nickname: 'C' },
      { seatIndex: 3, nickname: 'D' },
    ])
  );
  engine.startGame();

  const view0 = engine.getClientStateForViewer(0);
  assert.equal(view0.seats[0].hand.length, 7, 'Seat 0 must receive 7 cards');
  assert.equal(view0.seats[1].hand.length, 0, 'Seat 0 must NOT see Seat 1 hand');
  assert.equal(view0.seats[1].handCount, 7, 'Seat 1 handCount must still be 7');
  assert.equal(view0.seats[2].hand.length, 0, 'Seat 0 must NOT see Seat 2 hand');
  assert.equal(view0.seats[3].hand.length, 0, 'Seat 0 must NOT see Seat 3 hand');

  const spectatorView = engine.getClientStateForViewer(null);
  for (const s of [0, 1, 2, 3] as SeatIndex[]) {
    assert.equal(spectatorView.seats[s].hand.length, 0, 'Spectator must not see hidden hands');
  }
  assert.equal(engine.getTotalCardsInPlay(), 108);
  console.log('✓ 2. Bagi 7 kartu awal & privasi state per socket (pemain & spectator)');
}

function testSkipReverseDraw2StackAndWild4() {
  const announcements: ResortAnnouncementInput[] = [];

  // A. 4-pemain: Skip, Reverse (flip direction), Stacking +2 on +2, Wild, Wild +4
  const deck4 = buildScriptedDeck(
    [
      // Seat 0
      [
        c('red', 'skip'),
        c('red', 'reverse'),
        c('red', 'draw2'),
        c('wild', 'wild'),
        c('wild', 'wild4'),
        c('blue', '1'),
        c('green', '2'),
      ],
      // Seat 1 (punya +2 untuk stack!)
      [
        c('blue', 'draw2'),
        c('blue', '3'),
        c('green', '4'),
        c('yellow', '5'),
        c('yellow', '6'),
        c('green', '7'),
        c('blue', '8'),
      ],
      // Seat 2 (TIDAK punya +2 -> wajib ambil 4 kartu saat kena stack!)
      [
        c('red', '3'),
        c('red', '4'),
        c('yellow', '7'),
        c('yellow', '8'),
        c('green', '1'),
        c('green', '9'),
        c('blue', '4'),
      ],
      // Seat 3
      [
        c('red', '5'),
        c('blue', '5'),
        c('green', '5'),
        c('yellow', '1'),
        c('yellow', '2'),
        c('yellow', '3'),
        c('yellow', '4'),
      ],
    ],
    c('red', '0')
  );

  const engine = new ColorCardsEngine('cc-actions', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(202),
    scriptedDeck: deck4,
  });
  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 1, nickname: 'P1' },
      { seatIndex: 2, nickname: 'P2' },
      { seatIndex: 3, nickname: 'P3' },
    ])
  );
  engine.startGame();

  // 1) Seat 0 main Skip merah -> Seat 1 dilewati, giliran ke Seat 2
  const s0Skip = engine.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'skip')!;
  assert.ok(engine.handleAction(0, { type: 'play', cardId: s0Skip.id }).ok);
  assert.equal(engine.getClientStateForViewer(0).currentTurn, 2, 'Skip must skip Seat 1 to Seat 2');

  // Seat 2 main Red 3 -> giliran Seat 3; Seat 3 main Red 5 -> giliran balik ke Seat 0
  const s2Red3 = engine.getClientStateForViewer(2).seats[2].hand.find((x) => x.color === 'red' && x.value === '3')!;
  assert.ok(engine.handleAction(2, { type: 'play', cardId: s2Red3.id }).ok);
  assert.equal(engine.getClientStateForViewer(0).currentTurn, 3);
  const s3Red5 = engine.getClientStateForViewer(3).seats[3].hand.find((x) => x.color === 'red' && x.value === '5')!;
  assert.ok(engine.handleAction(3, { type: 'play', cardId: s3Red5.id }).ok);
  assert.equal(engine.getClientStateForViewer(0).currentTurn, 0);

  // 2) Seat 0 main +2 Merah -> Seat 1 punya +2 Biru, jadi pendingDrawStack = 2 & giliran ke Seat 1!
  const s0Draw2 = engine.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'draw2')!;
  assert.ok(engine.handleAction(0, { type: 'play', cardId: s0Draw2.id }).ok);
  let st = engine.getClientStateForViewer(1);
  assert.equal(st.currentTurn, 1, 'Seat 1 has +2 so gets chance to stack');
  assert.equal(st.pendingDrawStack, 2, 'Pending stack should be 2');

  // Seat 1 tidak boleh main kartu non-+2 saat stack aktif
  const s1Blue3 = st.seats[1].hand.find((x) => x.value === '3')!;
  assert.equal(engine.handleAction(1, { type: 'play', cardId: s1Blue3.id }).ok, false);

  // Seat 1 STACK +2 Biru di atas +2 Merah! Seat 2 tidak punya +2 -> langsung ambil 4 kartu & dilewati ke Seat 3!
  const s2Before = engine.getClientStateForViewer(2).seats[2].handCount;
  const s1Draw2 = st.seats[1].hand.find((x) => x.value === 'draw2')!;
  assert.ok(engine.handleAction(1, { type: 'play', cardId: s1Draw2.id }).ok);
  st = engine.getClientStateForViewer(0);
  assert.equal(st.pendingDrawStack, 0, 'Stack absorbed by Seat 2');
  assert.equal(st.seats[2].handCount, s2Before + 4, 'Seat 2 must draw 4 stacked cards');
  assert.equal(st.currentTurn, 3, 'Seat 2 skipped -> turn advances to Seat 3');

  // 3) Seat 3 main Blue 5 -> Seat 0; Seat 0 main Wild tanpa warna ditolak, dengan 'red' diterima
  const s3Blue5 = engine.getClientStateForViewer(3).seats[3].hand.find((x) => x.color === 'blue' && x.value === '5')!;
  assert.ok(engine.handleAction(3, { type: 'play', cardId: s3Blue5.id }).ok);
  const s0Wild = engine.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'wild')!;
  assert.equal(engine.handleAction(0, { type: 'play', cardId: s0Wild.id }).ok, false);
  assert.ok(engine.handleAction(0, { type: 'play', cardId: s0Wild.id, chosenColor: 'red' }).ok);
  assert.equal(engine.getClientStateForViewer(0).activeColor, 'red');
  assert.equal(engine.getClientStateForViewer(0).currentTurn, 1);

  // Seat 1 ambil 1 kartu (bisa play/pass) -> cek draw & pass_drawn
  // B. Tes 4-pemain Reverse & Wild +4 di ronde khusus
  const deckRev = buildScriptedDeck(
    [
      [c('red', 'reverse'), c('wild', 'wild4'), c('red', '1'), c('red', '2'), c('red', '3'), c('red', '4'), c('red', '5')],
      [c('blue', '1'), c('blue', '2'), c('blue', '3'), c('blue', '4'), c('blue', '5'), c('blue', '6'), c('blue', '7')],
      [c('green', '1'), c('green', '2'), c('green', '3'), c('green', '4'), c('green', '5'), c('green', '6'), c('green', '7')],
      [c('red', '6'), c('yellow', '1'), c('yellow', '2'), c('yellow', '3'), c('yellow', '4'), c('yellow', '5'), c('yellow', '6')],
    ],
    c('red', '0')
  );
  const engRev = new ColorCardsEngine('cc-rev4', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(303),
    scriptedDeck: deckRev,
  });
  engRev.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 1, nickname: 'P1' },
      { seatIndex: 2, nickname: 'P2' },
      { seatIndex: 3, nickname: 'P3' },
    ])
  );
  engRev.startGame();
  const revCard = engRev.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'reverse')!;
  assert.ok(engRev.handleAction(0, { type: 'play', cardId: revCard.id }).ok);
  assert.equal(engRev.getClientStateForViewer(0).direction, -1, 'Direction must flip to -1');
  assert.equal(engRev.getClientStateForViewer(0).currentTurn, 3, '4-player Reverse goes from Seat 0 to Seat 3');

  // Seat 3 main Red 6 -> kembali ke Seat 2 (arah -1); test Wild +4 pada 2 pemain
  const deck2p = buildScriptedDeck(
    [
      [c('red', 'reverse'), c('wild', 'wild4'), c('red', '1'), c('red', '2'), c('red', '3'), c('red', '4'), c('red', '5')],
      [c('blue', '1'), c('blue', '2'), c('blue', '3'), c('blue', '4'), c('blue', '5'), c('blue', '6'), c('blue', '7')],
    ],
    c('red', '0')
  );
  const eng2p = new ColorCardsEngine('cc-2p', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(404),
    scriptedDeck: deck2p,
  });
  eng2p.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 2, nickname: 'P2' },
    ])
  );
  eng2p.startGame();
  const rev2p = eng2p.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'reverse')!;
  assert.ok(eng2p.handleAction(0, { type: 'play', cardId: rev2p.id }).ok);
  assert.equal(eng2p.getClientStateForViewer(0).direction, -1, '2p Reverse flips visual direction');
  assert.equal(eng2p.getClientStateForViewer(0).currentTurn, 0, '2p Reverse acts like Skip -> Seat 0 plays again!');

  // Seat 0 main Wild +4 pilih Hijau -> Seat 2 ambil 4 kartu (7 -> 11) & dilewati -> giliran tetap Seat 0!
  const w4 = eng2p.getClientStateForViewer(0).seats[0].hand.find((x) => x.value === 'wild4')!;
  assert.ok(eng2p.handleAction(0, { type: 'play', cardId: w4.id, chosenColor: 'green' }).ok);
  const st2p = eng2p.getClientStateForViewer(0);
  assert.equal(st2p.activeColor, 'green');
  assert.equal(st2p.seats[2].handCount, 11, 'Wild +4 must force opponent to draw 4 cards');
  assert.equal(st2p.currentTurn, 0, 'Wild +4 must skip opponent in 2-player mode');
  assert.equal(eng2p.getTotalCardsInPlay(), 108);

  console.log('✓ 3. Skip, Reverse (4p & 2p=Skip), Stacking +2, Wild, dan Wild +4 tervalidasi');
}

function testDrawPlayOrPassAndUnoCatchPenalty() {
  const announcements: ResortAnnouncementInput[] = [];

  // Tes Draw 1 kartu sah -> boleh main langsung atau Pass
  const deckDraw = buildScriptedDeck(
    [
      // Seat 0 tidak punya warna Merah maupun angka 0 -> harus Draw!
      [c('blue', '1'), c('blue', '2'), c('green', '3'), c('green', '4'), c('yellow', '5'), c('yellow', '6'), c('blue', '7')],
      [c('red', '1'), c('red', '2'), c('red', '3'), c('red', '4'), c('red', '5'), c('red', '6'), c('red', '7')],
    ],
    c('red', '0'),
    // Kartu teratas Draw Pile adalah Red 9 (SAH dimainkan!), diikuti Green 8 (tidak sah)
    [c('red', '9'), c('green', '8')]
  );

  const eng = new ColorCardsEngine('cc-draw', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(505),
    scriptedDeck: deckDraw,
  });
  eng.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 2, nickname: 'P2' },
    ])
  );
  eng.startGame();

  assert.ok(eng.handleAction(0, { type: 'draw' }).ok);
  let st = eng.getClientStateForViewer(0);
  assert.equal(st.currentTurn, 0, 'Drawn card is playable -> turn stays on Seat 0');
  assert.ok(st.drawnPlayableCardId, 'drawnPlayableCardId must be set');
  assert.equal(st.canPassDrawn, true);

  // Pilih Pass -> giliran pindah ke Seat 2
  assert.ok(eng.handleAction(0, { type: 'pass_drawn' }).ok);
  assert.equal(eng.getClientStateForViewer(0).currentTurn, 2);

  // Sekarang tes aturan UNO! & penalti Tangkap! (+2 kartu)
  // Seat 2 punya 7 kartu merah (1..7) — mainkan 6 kartu berturut-turut sampai sisa 1 kartu!
  const deckUno = buildScriptedDeck(
    [
      [c('red', '1'), c('red', '2'), c('red', '3'), c('red', '4'), c('red', '5'), c('red', '6'), c('red', '7')],
      [c('red', '1'), c('red', '2'), c('red', '3'), c('red', '4'), c('red', '5'), c('red', '6'), c('red', '7')],
    ],
    c('red', '0')
  );
  const engUno = new ColorCardsEngine('cc-uno', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(606),
    scriptedDeck: deckUno,
  });
  engUno.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 2, nickname: 'P2' },
    ])
  );
  engUno.startGame();

  // Mainkan bergantian hingga Seat 0 turun dari 2 -> 1 kartu!
  for (let round = 0; round < 5; round++) {
    const c0 = engUno.getClientStateForViewer(0).seats[0].hand[0];
    assert.ok(engUno.handleAction(0, { type: 'play', cardId: c0.id }).ok);
    const c2 = engUno.getClientStateForViewer(2).seats[2].hand[0];
    assert.ok(engUno.handleAction(2, { type: 'play', cardId: c2.id }).ok);
  }
  assert.equal(engUno.getClientStateForViewer(0).seats[0].handCount, 2);

  // Seat 0 main kartu ke-6 -> sisa 1 kartu! (Jendela 3 detik UNO! terbuka)
  const c0Sixth = engUno.getClientStateForViewer(0).seats[0].hand[0];
  assert.ok(engUno.handleAction(0, { type: 'play', cardId: c0Sixth.id }).ok);
  assert.equal(engUno.getClientStateForViewer(0).seats[0].handCount, 1);

  // Selama 3 detik belum lewat, Seat 2 BELUM boleh menangkap!
  assert.equal(
    engUno.handleAction(2, { type: 'catch_uno', targetSeat: 0 }).ok,
    false,
    'Opponent cannot catch during 3s UNO grace window'
  );

  // Simulasikan 3 detik lewat tanpa Seat 0 menekan UNO! -> Seat 2 tekan "Tangkap!"
  assert.equal(engUno.expireUnoWindowForTest(0), true);
  assert.ok(
    engUno.handleAction(2, { type: 'catch_uno', targetSeat: 0 }).ok,
    'Opponent must be able to catch after 3s window expires'
  );
  assert.equal(
    engUno.getClientStateForViewer(0).seats[0].handCount,
    3,
    'Caught player must receive +2 penalty cards (1 -> 3)'
  );

  // Sekarang Seat 2 main kartu ke-6 -> sisa 1 kartu, lalu tekan UNO! tepat waktu -> aman!
  const c2Sixth = engUno.getClientStateForViewer(2).seats[2].hand[0];
  assert.ok(engUno.handleAction(2, { type: 'play', cardId: c2Sixth.id }).ok);
  assert.equal(engUno.getClientStateForViewer(2).seats[2].handCount, 1);
  assert.ok(engUno.handleAction(2, { type: 'call_uno' }).ok, 'Player can call UNO! within 3s');
  assert.equal(engUno.getClientStateForViewer(2).seats[2].unoSafe, true);
  assert.equal(
    engUno.handleAction(0, { type: 'catch_uno', targetSeat: 2 }).ok,
    false,
    'Safe UNO! player cannot be caught'
  );

  // Seat 0 main 1 kartu -> Seat 2 main kartu terakhirnya (0 kartu) -> langsung menang & masuk Live Atrium Ticker!
  const c0Play = engUno.getClientStateForViewer(0).playableCardIds[0];
  if (c0Play) {
    assert.ok(engUno.handleAction(0, { type: 'play', cardId: c0Play }).ok);
  } else {
    assert.ok(engUno.handleAction(0, { type: 'draw' }).ok);
    if (engUno.getClientStateForViewer(0).canPassDrawn) {
      assert.ok(engUno.handleAction(0, { type: 'pass_drawn' }).ok);
    }
  }
  const c2Last = engUno.getClientStateForViewer(2).seats[2].hand[0];
  assert.ok(engUno.handleAction(2, { type: 'play', cardId: c2Last.id }).ok);
  assert.equal(engUno.getPhase(), 'round_end');
  assert.equal(engUno.getClientStateForViewer(2).roundSummary?.winnerSeat, 2);
  assert.equal(announcements.length, 1, 'Winner must be announced to Live Atrium Ticker');
  assert.equal(announcements[0].gameId, COLOR_CARDS_GAME_ID);
  assert.equal(announcements[0].winnerName, 'P2');

  console.log('✓ 4. Ambil 1 kartu (play/pass), jendela 3 detik UNO!, penalti Tangkap +2, & Live Ticker');
}

function testReshuffleWhenDrawPileEmpty() {
  const announcements: ResortAnnouncementInput[] = [];
  // Buat skenario dek kecil (17 kartu saja via scriptedDeck? Engine memakai semua 108 kartu,
  // jadi kita kuras Draw Pile dengan cepat melalui draw & play sampai Draw Pile menyentuh 0 lalu reshuffle!)
  const engine = new ColorCardsEngine('cc-reshuffle', createTestCallbacks(announcements), {
    instantMode: true,
    rng: makeRng(707),
  });
  engine.syncSeats(
    makeSeats([
      { seatIndex: 0, nickname: 'P0' },
      { seatIndex: 1, nickname: 'P1' },
      { seatIndex: 2, nickname: 'P2' },
      { seatIndex: 3, nickname: 'P3' },
    ])
  );
  engine.startGame();

  // Awal: 4×7=28 kartu di tangan + 1 kartu discard = 79 kartu di drawPile.
  // Kita mainkan beberapa kartu dulu agar discardPile punya banyak kartu, lalu draw hingga drawPile 0 & reshuffle!
  let reshuffledObserved = false;
  let prevDrawPile = engine.getClientStateForViewer(0).drawPileCount;

  for (let step = 0; step < 260 && engine.getPhase() === 'playing'; step++) {
    const turn = engine.getClientStateForViewer(0).currentTurn;
    const view = engine.getClientStateForViewer(turn);

    // Paksa buang kartu dulu kalau tangan > 9 agar discardPile terisi, lalu draw terus sampai reshuffle
    if (view.canPassDrawn) {
      engine.handleAction(turn, { type: 'pass_drawn' });
    } else if (view.playableCardIds.length > 0 && view.seats[turn].handCount > 2 && view.discardCount < 18) {
      const cardId = view.playableCardIds[0];
      const card = view.seats[turn].hand.find((x) => x.id === cardId)!;
      engine.handleAction(turn, {
        type: 'play',
        cardId,
        chosenColor: card.color === 'wild' ? 'red' : undefined,
      });
    } else if (view.canDraw) {
      engine.handleAction(turn, { type: 'draw' });
    }

    const after = engine.getClientStateForViewer(0);
    if (after.drawPileCount > prevDrawPile) {
      reshuffledObserved = true;
      assert.equal(after.discardCount, 1, 'After reshuffle, discard pile must keep exactly 1 top card');
      assert.equal(engine.getTotalCardsInPlay(), 108, 'Total cards must remain exactly 108 after reshuffle');
      break;
    }
    prevDrawPile = after.drawPileCount;
  }

  assert.equal(reshuffledObserved, true, 'Draw pile reshuffle must trigger when drawPile runs empty');
  console.log('✓ 5. Reshuffle otomatis saat Draw Pile habis (kartu teratas tetap & total tetap 108)');
}

function test50RoundsUnbeatableVsEasy() {
  const ROUNDS = 50;
  let unbeatableWins = 0;
  let easyWins = 0;
  let tickerCount = 0;
  let totalTurns = 0;

  for (let r = 0; r < ROUNDS; r++) {
    const announcements: ResortAnnouncementInput[] = [];
    const engine = new ColorCardsEngine(`cc-sim-${r}`, createTestCallbacks(announcements), {
      instantMode: true,
      rng: makeRng(9000 + r * 7919),
    });

    // Rotasi kursi starter agar adil 50/50 antara Seat 0 dan Seat 2
    const unbeatableSeat: SeatIndex = r % 2 === 0 ? 0 : 2;
    const easySeat: SeatIndex = r % 2 === 0 ? 2 : 0;

    engine.syncSeats(
      makeSeats([
        {
          seatIndex: unbeatableSeat,
          nickname: 'CPU Unbeatable',
          isBot: true,
          botDifficulty: 'unbeatable',
        },
        {
          seatIndex: easySeat,
          nickname: 'CPU Easy',
          isBot: true,
          botDifficulty: 'easy',
        },
      ])
    );

    engine.startGame();

    let steps = 0;
    const MAX_STEPS = 1200;
    while (engine.getPhase() === 'playing' && steps < MAX_STEPS) {
      const stepped = engine.stepBotIfNeeded();
      assert.equal(stepped, true, `Round ${r} stalled at step ${steps}`);
      steps += 1;
    }

    assert.equal(
      engine.getPhase(),
      'round_end',
      `Round ${r} must terminate within ${MAX_STEPS} steps`
    );
    assert.equal(
      engine.getTotalCardsInPlay(),
      108,
      `Round ${r} must conserve all 108 cards`
    );
    assert.equal(announcements.length, 1, `Round ${r} must emit Live Atrium Ticker announcement`);
    tickerCount += announcements.length;
    totalTurns += steps;

    const summary = engine.getClientStateForViewer(null).roundSummary!;
    if (summary.winnerSeat === unbeatableSeat) {
      unbeatableWins += 1;
    } else if (summary.winnerSeat === easySeat) {
      easyWins += 1;
    }
  }

  const winRate = ((unbeatableWins / ROUNDS) * 100).toFixed(1);
  console.log(
    `✓ 6. Simulasi ${ROUNDS} ronde CPU Unbeatable vs Easy: Unbeatable ${unbeatableWins} - ${easyWins} Easy (${winRate}% win rate, rata-rata ${(totalTurns / ROUNDS).toFixed(1)} langkah/ronde, ${tickerCount} pengumuman Ticker)`
  );
  assert.ok(
    unbeatableWins > easyWins,
    `Expected Unbeatable (${unbeatableWins}) to beat Easy (${easyWins}) across ${ROUNDS} rounds`
  );
}

console.log('=== Menjalankan Pengujian Otomatis 3D Kartu Warna (Color Cards) ===');
testDeck108Validation();
testInitialDealAndPrivacy();
testSkipReverseDraw2StackAndWild4();
testDrawPlayOrPassAndUnoCatchPenalty();
testReshuffleWhenDrawPileEmpty();
test50RoundsUnbeatableVsEasy();
console.log('=== SEMUA PENGUJIAN 3D KARTU WARNA LOLOS 100% ===');
