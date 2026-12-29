import { useGLTF } from '@react-three/drei';
import { BLENDER_CHARACTER_GLB_URL } from '@3dgames/shared';

export const DRACO_DECODER_PATH = '/draco/';

// Configure drei's global useGLTF decoder path to our local Draco WASM decoder
useGLTF.setDecoderPath(DRACO_DECODER_PATH);

export const BLENDER_MODELS = {
  grandHall: '/models/blender/resort/grand_hall.glb',
  cashierDesk: '/models/blender/resort/cashier_desk.glb',
  chairLuxury: '/models/blender/resort/chair_luxury.glb',
  pottedPlant: '/models/blender/resort/potted_plant.glb',
  loungeSofa: '/models/blender/resort/lounge_sofa.glb',
  character: BLENDER_CHARACTER_GLB_URL,
  tableMahjong: '/models/blender/tables/table_mahjong.glb',
  tableChess: '/models/blender/tables/table_chess.glb',
  chessPieces: '/models/blender/tables/chess_pieces.glb',
  tableBlackjack: '/models/blender/tables/table_blackjack.glb',
  tablePoker: '/models/blender/tables/table_poker.glb',
  tableCapsa: '/models/blender/tables/table_capsa.glb',
  tableLudo: '/models/blender/tables/table_ludo.glb',
  tableSnakes: '/models/blender/tables/table_snakes.glb',
  tableOthello: '/models/blender/tables/table_othello.glb',
} as const;

export const HALL_COLLIDERS_URL = '/models/blender/resort/hall_colliders.json';

export interface PreloadStageItem {
  url: string;
  stageLabel: string;
  kind: 'glb' | 'json';
}

export const PRELOAD_MANIFEST: readonly PreloadStageItem[] = [
  { url: BLENDER_MODELS.grandHall, stageLabel: 'Memuat Grand Hall...', kind: 'glb' },
  { url: BLENDER_MODELS.cashierDesk, stageLabel: 'Memuat Grand Hall...', kind: 'glb' },
  { url: BLENDER_MODELS.chairLuxury, stageLabel: 'Memuat Grand Hall...', kind: 'glb' },
  { url: BLENDER_MODELS.pottedPlant, stageLabel: 'Memuat Grand Hall...', kind: 'glb' },
  { url: BLENDER_MODELS.loungeSofa, stageLabel: 'Memuat Grand Hall...', kind: 'glb' },
  { url: HALL_COLLIDERS_URL, stageLabel: 'Memuat Grand Hall...', kind: 'json' },
  { url: BLENDER_MODELS.tableMahjong, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableChess, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableBlackjack, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tablePoker, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableCapsa, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableLudo, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableSnakes, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.tableOthello, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
  { url: BLENDER_MODELS.character, stageLabel: 'Menyiapkan Karakter 3D...', kind: 'glb' },
];

export interface PreloadProgressState {
  percent: number;
  label: string;
  loadedCount: number;
  totalCount: number;
}

type ProgressListener = (state: PreloadProgressState) => void;

let cachedPreloadDone = false;
let cachedCollidersData: Record<string, unknown> | null = null;
let inFlightPreloadPromise: Promise<void> | null = null;
let lastProgressState: PreloadProgressState | null = null;
const progressListeners = new Set<ProgressListener>();

export function isBlenderAssetsPreloaded(): boolean {
  return cachedPreloadDone;
}

export function getHallColliders(): Record<string, unknown> | null {
  return cachedCollidersData;
}

export function getLoadedHallColliders(): Record<string, unknown> | null {
  return cachedCollidersData;
}

function broadcastProgress(state: PreloadProgressState): void {
  lastProgressState = state;
  for (const listener of progressListeners) {
    listener(state);
  }
}

/**
 * Preloads all Draco-compressed Blender GLBs (warming browser HTTP cache once and priming
 * drei's useGLTF cache without double Draco WASM decoding or Three.js scene leaks) and
 * fetches hall_colliders.json. Deduplicates concurrent calls (e.g. React StrictMode).
 */
export async function preloadAllBlenderAssets(
  onProgress: ProgressListener
): Promise<void> {
  const totalSteps = PRELOAD_MANIFEST.length;
  if (cachedPreloadDone) {
    onProgress({
      percent: 100,
      label: 'Grand Hall Siap!',
      loadedCount: totalSteps,
      totalCount: totalSteps,
    });
    return;
  }

  progressListeners.add(onProgress);
  if (lastProgressState) {
    onProgress(lastProgressState);
  }

  if (!inFlightPreloadPromise) {
    inFlightPreloadPromise = (async () => {
      let completed = 0;

      const emit = (label: string, extraFraction = 0) => {
        const pct = Math.min(99, Math.round(((completed + extraFraction) / totalSteps) * 100));
        broadcastProgress({
          percent: pct,
          label,
          loadedCount: completed,
          totalCount: totalSteps,
        });
      };

      emit('Memuat Grand Hall...', 0.05);

      for (const item of PRELOAD_MANIFEST) {
        emit(item.stageLabel, 0.15);
        try {
          if (item.kind === 'json') {
            const res = await fetch(item.url);
            if (res.ok) {
              cachedCollidersData = (await res.json()) as Record<string, unknown>;
            }
          } else {
            // Warm browser HTTP cache first, then trigger drei's single useGLTF cache preload
            const res = await fetch(item.url);
            if (res.ok) {
              await res.arrayBuffer();
            }
            useGLTF.preload(item.url, DRACO_DECODER_PATH);
          }
        } catch (err) {
          console.warn(`[Preloader] Gagal memuat ${item.url}:`, err);
        }
        completed += 1;
        emit(item.stageLabel, 0);
      }

      cachedPreloadDone = true;
      broadcastProgress({
        percent: 100,
        label: 'Grand Hall Siap!',
        loadedCount: totalSteps,
        totalCount: totalSteps,
      });
    })().finally(() => {
      inFlightPreloadPromise = null;
    });
  }

  try {
    await inFlightPreloadPromise;
  } finally {
    progressListeners.delete(onProgress);
  }
}
