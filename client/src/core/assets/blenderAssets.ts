import { useGLTF } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import * as THREE from 'three';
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
  { url: BLENDER_MODELS.chessPieces, stageLabel: 'Memuat Meja Game...', kind: 'glb' },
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

let cachedPreloadDone = false;
let cachedCollidersData: Record<string, unknown> | null = null;

export function isBlenderAssetsPreloaded(): boolean {
  return cachedPreloadDone;
}

export function getLoadedHallColliders(): Record<string, unknown> | null {
  return cachedCollidersData;
}

/**
 * Warms up Draco decoding + WebGL shaders on a tiny offscreen canvas so entering
 * the 3D Grand Open-Plan Hall has 0 freeze / 0 stutter on both mobile & desktop.
 */
async function warmupShadersAndGeometries(loadedScenes: THREE.Object3D[]): Promise<void> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 2, 5);
    scene.add(new THREE.AmbientLight(0xffffff, 1));
    scene.add(new THREE.DirectionalLight(0xfff6e5, 1));

    const tempGroup = new THREE.Group();
    for (const root of loadedScenes) {
      tempGroup.add(root.clone(false));
    }
    scene.add(tempGroup);
    renderer.compile(scene, camera);
    renderer.render(scene, camera);
    renderer.dispose();
  } catch {
    // WebGL context fallback: continue gracefully without blocking entry
  }
}

/**
 * Preloads all Draco-compressed Blender GLBs (into both browser cache & useGLTF cache),
 * fetches hall_colliders.json, and warms up shaders while reporting 0% -> 100% progress.
 */
export async function preloadAllBlenderAssets(
  onProgress: (state: PreloadProgressState) => void
): Promise<void> {
  const totalSteps = PRELOAD_MANIFEST.length + 1; // +1 for shader warmup
  if (cachedPreloadDone) {
    onProgress({
      percent: 100,
      label: 'Grand Hall Siap!',
      loadedCount: totalSteps,
      totalCount: totalSteps,
    });
    return;
  }

  // Trigger drei's internal cache preload for every GLB URL with Draco decoder
  for (const item of PRELOAD_MANIFEST) {
    if (item.kind === 'glb') {
      useGLTF.preload(item.url, DRACO_DECODER_PATH);
    }
  }

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  let completed = 0;
  const loadedScenes: THREE.Object3D[] = [];

  const emitProgress = (label: string, extraFraction = 0) => {
    const pct = Math.min(99, Math.round(((completed + extraFraction) / totalSteps) * 100));
    onProgress({
      percent: pct,
      label,
      loadedCount: completed,
      totalCount: totalSteps,
    });
  };

  emitProgress('Memuat Grand Hall...', 0.05);

  for (const item of PRELOAD_MANIFEST) {
    emitProgress(item.stageLabel, 0.15);
    try {
      if (item.kind === 'json') {
        const res = await fetch(item.url);
        if (res.ok) {
          cachedCollidersData = (await res.json()) as Record<string, unknown>;
        }
      } else {
        const gltf = await gltfLoader.loadAsync(item.url);
        if (gltf?.scene) {
          loadedScenes.push(gltf.scene);
        }
      }
    } catch (err) {
      console.warn(`[Preloader] Gagal memuat ${item.url}:`, err);
    }
    completed += 1;
    emitProgress(item.stageLabel, 0);
  }

  emitProgress('Menghangatkan Shader...', 0.3);
  await warmupShadersAndGeometries(loadedScenes);
  dracoLoader.dispose();

  cachedPreloadDone = true;
  onProgress({
    percent: 100,
    label: 'Grand Hall Siap!',
    loadedCount: totalSteps,
    totalCount: totalSteps,
  });
}
