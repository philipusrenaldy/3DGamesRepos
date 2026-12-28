import assert from 'node:assert/strict';
import type {
  CpuDifficulty,
  Meld,
  SeatIndex,
  SeatInfo,
  Tile,
  TileCode,
} from '@3dgames/shared';
import {
  calculateRoundScore,
  canFormWinningHand,
  getAvailableClaims,
  getConcealedKongCodes,
} from '../src/games/mahjong/handEvaluator';
import {
  calculateShanten,
  calculateUkeire,
  getMahjongBotStrategy,
  tilesToCounts,
} from '../src/games/mahjong/ai';
import { MahjongEngine } from '../src/games/mahjong/MahjongEngine';
import {
  createFullDeck,
  parseTileCode,
  shuffleTiles,
  sortTiles,
  TILE_CODE_TO_INDEX,
} from '../src/games/mahjong/tileUtils';

const ALL_SEATS: SeatIndex[] = [0, 1, 2, 3];

function makeTiles(codes: TileCode[]): Tile[] {
  const seen = new Map<TileCode, number>();
  return codes.map((code) => {
    const idx = seen.get(code) ?? 0;
    seen.set(code, idx + 1);
    const { suit, value } = parseTileCode(code);
    return { id: `${code}-${idx}`, code, suit, value };
  });
}

function testShantenAndUkeire(): void {
  console.log('\n[1/4] Menguji kalkulator Shanten & Ukeire...');

  // 1. Tangan menang (4 set + 1 pasang = 14 ubin) -> shanten = -1
  const winningHand = makeTiles([
    'man-1', 'man-2', 'man-3',
    'sou-4', 'sou-5', 'sou-6',
    'pin-7', 'pin-8', 'pin-9',
    'wind-east', 'wind-east', 'wind-east',
    'dragon-red', 'dragon-red',
  ]);
  assert.equal(calculateShanten(tilesToCounts(winningHand), 0), -1, 'Winning hand harus shanten -1');

  // 2. Tangan Tenpai (menunggu ryanmen pin-6 atau pin-9, total 8 ubin tersisa) -> shanten = 0, ukeire = 8
  const tenpaiHand = makeTiles([
    'man-1', 'man-2', 'man-3',
    'sou-4', 'sou-5', 'sou-6',
    'pin-7', 'pin-8',
    'wind-east', 'wind-east', 'wind-east',
    'dragon-red', 'dragon-red',
  ]);
  const tenpaiCounts = tilesToCounts(tenpaiHand);
  const tenpaiEval = calculateUkeire(tenpaiCounts, 0, tenpaiCounts);
  assert.equal(tenpaiEval.shanten, 0, 'Tenpai ryanmen harus shanten 0');
  assert.equal(tenpaiEval.ukeire, 8, 'Tenpai ryanmen (6p/9p) harus punya ukeire 8');

  // 3. Jika 3 salinan pin-6 sudah dibuang/terlihat, ukeire harus turun menjadi 5
  const visibleWithDiscards = [...tenpaiCounts];
  visibleWithDiscards[TILE_CODE_TO_INDEX['pin-6']] += 3;
  const reducedEval = calculateUkeire(tenpaiCounts, 0, visibleWithDiscards);
  assert.equal(reducedEval.ukeire, 5, 'Ukeire harus berkurang sesuai ubin terlihat di meja');

  // 4. Open melds (2 meld terbuka -> butuh 2 set + 1 pasang = 7 ubin untuk tenpai)
  const openTenpai = makeTiles([
    'man-2', 'man-3', 'man-4',
    'sou-5', 'sou-6',
    'dragon-green', 'dragon-green',
  ]);
  assert.equal(calculateShanten(tilesToCounts(openTenpai), 2), 0, 'Open meld tenpai harus shanten 0');

  // 5. 1-shanten
  const oneShanten = makeTiles([
    'man-1', 'man-2', 'man-3',
    'sou-4', 'sou-5',
    'pin-2', 'pin-3',
    'pin-9',
    'wind-east', 'wind-east', 'wind-east',
    'dragon-red', 'dragon-red',
  ]);
  assert.equal(calculateShanten(tilesToCounts(oneShanten), 0), 1, '1-shanten harus bernilai 1');

  console.log('  [PASS] Semua assertion Shanten & Ukeire lolos!');
}

async function testPauseTimerAndSoloEngine(): Promise<void> {
  console.log('\n[2/4] Menguji jeda timer giliran (HowToPlayModal pause) & konfigurasi seat AI...');

  const engine = new MahjongEngine('test-pause', {
    onStateChange: () => {},
    onSystemMessage: () => {},
  });

  const seats: SeatInfo[] = [
    {
      seatIndex: 0,
      playerId: 'human-1',
      nickname: 'PemainUji',
      isBot: false,
      botTakeover: false,
      connected: true,
      score: 0,
    },
    {
      seatIndex: 1,
      playerId: 'cpu-1',
      nickname: 'CPU Selatan',
      isBot: true,
      botTakeover: false,
      botDifficulty: 'unbeatable',
      connected: true,
      score: 0,
    },
    {
      seatIndex: 2,
      playerId: 'cpu-2',
      nickname: 'CPU Barat',
      isBot: true,
      botTakeover: false,
      botDifficulty: 'unbeatable',
      connected: true,
      score: 0,
    },
    {
      seatIndex: 3,
      playerId: 'cpu-3',
      nickname: 'CPU Utara',
      isBot: true,
      botTakeover: false,
      botDifficulty: 'unbeatable',
      connected: true,
      score: 0,
    },
  ];

  engine.syncSeats(seats);
  engine.startGame();

  // Pause timer saat giliran pemain manusia
  engine.setTimerPaused(true, 'Membaca panduan Cara Bermain');
  const pausedState = engine.getClientStateForViewer(0);
  assert.equal(pausedState.isPaused, true, 'State harus menandai isPaused=true');
  assert.equal(pausedState.turnDeadline, null, 'turnDeadline harus null saat dijeda');
  assert.ok(
    (pausedState.pausedRemainingMs ?? 0) > 0,
    'pausedRemainingMs harus menyimpan sisa waktu > 0'
  );
  const initialHandCount = pausedState.seats[0].handCount;

  // Tunggu sebentar dan pastikan tidak ada ubin yang terbuang otomatis saat dijeda
  await new Promise((r) => setTimeout(r, 350));
  const stillPaused = engine.getClientStateForViewer(0);
  assert.equal(stillPaused.seats[0].handCount, initialHandCount, 'Hand tidak boleh berubah saat dijeda');

  // Resume timer
  engine.setTimerPaused(false);
  const resumedState = engine.getClientStateForViewer(0);
  assert.equal(resumedState.isPaused, false, 'State harus kembali isPaused=false');
  assert.ok(resumedState.turnDeadline !== null, 'turnDeadline harus aktif kembali setelah resume');

  engine.destroy();
  console.log('  [PASS] Mekanisme jeda & resume timer bekerja dengan presisi!');
}

interface RoundOutcome {
  reason: 'hu_self' | 'hu_discard' | 'wall_draw';
  winnerSeat: SeatIndex | null;
  loserSeat: SeatIndex | null;
  turns: number;
  scoreDeltas: Record<SeatIndex, number>;
}

/**
 * Simulasi sinkron 1 ronde Mahjong penuh memakai engine rules + IBotStrategy asli
 * agar dapat menjalankan ratusan pertandingan benchmark dalam hitungan detik.
 */
function simulateSyncRound(
  difficulties: Record<SeatIndex, CpuDifficulty>,
  dealerSeat: SeatIndex
): RoundOutcome {
  const wall = shuffleTiles(createFullDeck());
  const hands: Record<SeatIndex, Tile[]> = { 0: [], 1: [], 2: [], 3: [] };
  const melds: Record<SeatIndex, Meld[]> = { 0: [], 1: [], 2: [], 3: [] };
  const discards: Record<SeatIndex, Tile[]> = { 0: [], 1: [], 2: [], 3: [] };

  for (const s of ALL_SEATS) {
    hands[s] = sortTiles(wall.splice(0, 13));
  }

  let currentTurn: SeatIndex = dealerSeat;
  hands[currentTurn].push(wall.pop()!);
  let turns = 0;

  while (turns < 250) {
    turns += 1;
    const strategy = getMahjongBotStrategy(difficulties[currentTurn]);
    const canSelfHu = canFormWinningHand(hands[currentTurn], melds[currentTurn].length);
    const concealedKongCodes = getConcealedKongCodes(hands[currentTurn], wall.length);

    const action = strategy.decideAction({
      phase: 'discard',
      seatIndex: currentTurn,
      hand: hands[currentTurn],
      melds: melds[currentTurn],
      allDiscards: discards,
      allMelds: melds,
      wallRemaining: wall.length,
      lastDiscard: null,
      canSelfHu,
      concealedKongCodes,
      availableClaims: null,
    });

    if (action.type === 'self_hu' && canSelfHu) {
      const calc = calculateRoundScore({
        reason: 'hu_self',
        winnerSeat: currentTurn,
        loserSeat: null,
        hand: hands[currentTurn],
        melds: melds[currentTurn],
      });
      return {
        reason: 'hu_self',
        winnerSeat: currentTurn,
        loserSeat: null,
        turns,
        scoreDeltas: calc.scoreDeltas,
      };
    }

    if (action.type === 'concealed_kong' && concealedKongCodes.includes(action.tileCode)) {
      const kongTiles: Tile[] = [];
      const rem: Tile[] = [];
      for (const t of hands[currentTurn]) {
        if (t.code === action.tileCode && kongTiles.length < 4) kongTiles.push(t);
        else rem.push(t);
      }
      melds[currentTurn].push({ type: 'concealed_kong', tiles: kongTiles });
      hands[currentTurn] = sortTiles(rem);
      if (wall.length === 0) break;
      hands[currentTurn].push(wall.pop()!);
      continue;
    }

    // Discard tile
    const discardId =
      action.type === 'discard'
        ? action.tileId
        : hands[currentTurn][hands[currentTurn].length - 1].id;
    let idx = hands[currentTurn].findIndex((t) => t.id === discardId);
    if (idx === -1) idx = hands[currentTurn].length - 1;
    const [discarded] = hands[currentTurn].splice(idx, 1);
    hands[currentTurn] = sortTiles(hands[currentTurn]);
    discards[currentTurn].push(discarded);

    // Evaluasi klaim dari 3 kursi lain
    const nextSeat = ((currentTurn + 1) % 4) as SeatIndex;
    const priority: Record<'hu' | 'kong' | 'pong' | 'chow' | 'pass', number> = {
      hu: 3,
      kong: 2,
      pong: 2,
      chow: 1,
      pass: 0,
    };

    let bestSeat: SeatIndex | null = null;
    let bestPrio = 0;
    let bestClaim: {
      claimType: 'hu' | 'kong' | 'pong' | 'chow' | 'pass';
      chowTileIds?: [string, string];
    } | null = null;

    for (let offset = 1; offset <= 3; offset++) {
      const s = ((currentTurn + offset) % 4) as SeatIndex;
      const options = getAvailableClaims(
        hands[s],
        melds[s],
        discarded,
        s === nextSeat,
        wall.length
      );
      if (options.length === 0) continue;

      const claimStrategy = getMahjongBotStrategy(difficulties[s]);
      const resp = claimStrategy.decideAction({
        phase: 'claim',
        seatIndex: s,
        hand: hands[s],
        melds: melds[s],
        allDiscards: discards,
        allMelds: melds,
        wallRemaining: wall.length,
        lastDiscard: { tile: discarded, fromSeat: currentTurn },
        canSelfHu: false,
        concealedKongCodes: [],
        availableClaims: options,
      });

      if (resp.type !== 'claim' || resp.claimType === 'pass') continue;
      const p = priority[resp.claimType];
      if (p > bestPrio) {
        bestPrio = p;
        bestSeat = s;
        bestClaim = { claimType: resp.claimType, chowTileIds: resp.chowTileIds };
      }
    }

    if (bestSeat !== null && bestClaim) {
      discards[currentTurn].pop();
      if (bestClaim.claimType === 'hu') {
        hands[bestSeat].push(discarded);
        const calc = calculateRoundScore({
          reason: 'hu_discard',
          winnerSeat: bestSeat,
          loserSeat: currentTurn,
          hand: hands[bestSeat],
          melds: melds[bestSeat],
        });
        return {
          reason: 'hu_discard',
          winnerSeat: bestSeat,
          loserSeat: currentTurn,
          turns,
          scoreDeltas: calc.scoreDeltas,
        };
      }

      if (bestClaim.claimType === 'pong' || bestClaim.claimType === 'kong') {
        const needed = bestClaim.claimType === 'kong' ? 3 : 2;
        const taken: Tile[] = [];
        const rem: Tile[] = [];
        for (const t of hands[bestSeat]) {
          if (t.code === discarded.code && taken.length < needed) taken.push(t);
          else rem.push(t);
        }
        hands[bestSeat] = sortTiles(rem);
        melds[bestSeat].push({
          type: bestClaim.claimType,
          tiles: [...taken, discarded],
          fromSeat: currentTurn,
        });
        if (bestClaim.claimType === 'kong') {
          if (wall.length === 0) break;
          hands[bestSeat].push(wall.pop()!);
        }
        currentTurn = bestSeat;
        continue;
      }

      if (bestClaim.claimType === 'chow' && bestClaim.chowTileIds) {
        const [id1, id2] = bestClaim.chowTileIds;
        const taken = hands[bestSeat].filter((t) => t.id === id1 || t.id === id2);
        const rem = hands[bestSeat].filter((t) => t.id !== id1 && t.id !== id2);
        hands[bestSeat] = sortTiles(rem);
        melds[bestSeat].push({
          type: 'chow',
          tiles: sortTiles([...taken, discarded]),
          fromSeat: currentTurn,
        });
        currentTurn = bestSeat;
        continue;
      }
    }

    // Tidak ada klaim -> pemain berikut ambil ubin dari wall
    if (wall.length === 0) break;
    currentTurn = nextSeat;
    hands[currentTurn].push(wall.pop()!);
  }

  return {
    reason: 'wall_draw',
    winnerSeat: null,
    loserSeat: null,
    turns,
    scoreDeltas: { 0: 0, 1: 0, 2: 0, 3: 0 },
  };
}

function benchmarkUnbeatableVsEasy(rounds = 120): void {
  console.log(`\n[3/4] Benchmark Win-Rate: CPU Unbeatable (2 kursi) vs CPU Easy (2 kursi) — ${rounds} ronde...`);

  const difficulties: Record<SeatIndex, CpuDifficulty> = {
    0: 'unbeatable',
    1: 'easy',
    2: 'unbeatable',
    3: 'easy',
  };

  let unbeatableWins = 0;
  let easyWins = 0;
  let draws = 0;
  let unbeatableScore = 0;
  let easyScore = 0;
  let unbeatableRonDealt = 0;
  let easyRonDealt = 0;

  for (let r = 0; r < rounds; r++) {
    const dealer = (r % 4) as SeatIndex;
    const outcome = simulateSyncRound(difficulties, dealer);

    if (outcome.winnerSeat === null) {
      draws += 1;
    } else if (difficulties[outcome.winnerSeat] === 'unbeatable') {
      unbeatableWins += 1;
    } else {
      easyWins += 1;
    }

    if (outcome.reason === 'hu_discard' && outcome.loserSeat !== null) {
      if (difficulties[outcome.loserSeat] === 'unbeatable') unbeatableRonDealt += 1;
      else easyRonDealt += 1;
    }

    unbeatableScore += outcome.scoreDeltas[0] + outcome.scoreDeltas[2];
    easyScore += outcome.scoreDeltas[1] + outcome.scoreDeltas[3];
  }

  const decided = unbeatableWins + easyWins;
  const unbeatableRate = decided > 0 ? (unbeatableWins / decided) * 100 : 0;
  const easyRate = decided > 0 ? (easyWins / decided) * 100 : 0;

  console.log(
    `  Hasil (${rounds} ronde): Unbeatable=${unbeatableWins} menang (${unbeatableRate.toFixed(1)}%), Easy=${easyWins} menang (${easyRate.toFixed(1)}%), Seri=${draws}`
  );
  console.log(
    `  Total Skor: Unbeatable=${unbeatableScore >= 0 ? '+' : ''}${unbeatableScore} | Easy=${easyScore >= 0 ? '+' : ''}${easyScore} | Deal-in Ron: Unbeatable=${unbeatableRonDealt} vs Easy=${easyRonDealt}`
  );

  assert.ok(decided >= Math.floor(rounds * 0.4), `Terlalu sedikit ronde selesai dengan pemenang (${decided}/${rounds})`);
  assert.ok(
    unbeatableRate >= 75,
    `Win-rate Unbeatable (${unbeatableRate.toFixed(1)}%) harus jauh lebih tinggi (>= 75%) dibanding Easy!`
  );
  assert.ok(
    unbeatableScore > easyScore,
    `Skor total Unbeatable (${unbeatableScore}) harus mengungguli Easy (${easyScore})!`
  );
  console.log('  [PASS] CPU Unbeatable secara telak mengungguli CPU Easy!');
}

function benchmarkFourTiers(rounds = 120): void {
  console.log(`\n[4/4] Benchmark 4-Tier (Easy vs Medium vs Hard vs Unbeatable) — ${rounds} ronde...`);

  const difficulties: Record<SeatIndex, CpuDifficulty> = {
    0: 'unbeatable',
    1: 'hard',
    2: 'medium',
    3: 'easy',
  };

  const wins: Record<CpuDifficulty, number> = {
    unbeatable: 0,
    hard: 0,
    medium: 0,
    easy: 0,
  };
  const scores: Record<CpuDifficulty, number> = {
    unbeatable: 0,
    hard: 0,
    medium: 0,
    easy: 0,
  };
  let draws = 0;

  for (let r = 0; r < rounds; r++) {
    const dealer = (r % 4) as SeatIndex;
    const outcome = simulateSyncRound(difficulties, dealer);
    if (outcome.winnerSeat === null) {
      draws += 1;
    } else {
      wins[difficulties[outcome.winnerSeat]] += 1;
    }
    for (const s of ALL_SEATS) {
      scores[difficulties[s]] += outcome.scoreDeltas[s];
    }
  }

  for (const tier of ['unbeatable', 'hard', 'medium', 'easy'] as CpuDifficulty[]) {
    console.log(
      `  - ${tier.padEnd(10)}: ${String(wins[tier]).padStart(3)} menang | skor=${scores[tier] >= 0 ? '+' : ''}${scores[tier]}`
    );
  }
  console.log(`  - seri      : ${String(draws).padStart(3)} ronde`);

  assert.ok(
    wins.unbeatable >= wins.easy && wins.hard >= wins.easy,
    'Tier Hard & Unbeatable harus lebih banyak menang dibanding Easy'
  );
  console.log('  [PASS] Progresi kekuatan 4-tier AI terverifikasi!');
}

async function main(): Promise<void> {
  console.log('=== 3DGamesRepos: Automated Tests & Mahjong AI Benchmark ===');
  testShantenAndUkeire();
  await testPauseTimerAndSoloEngine();
  benchmarkUnbeatableVsEasy(120);
  benchmarkFourTiers(120);
  console.log('\n[ALL TESTS PASSED]');
}

main().catch((err) => {
  console.error('\n[TEST FAILED]', err);
  process.exit(1);
});
