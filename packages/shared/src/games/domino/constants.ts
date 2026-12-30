import { CpuDifficulty } from '../../core/bot';
import { SeatIndex } from '../../core/types';
import { DominoPip } from './types';

export const DOMINO_GAME_ID = 'domino';
export const DOMINO_HAND_SIZE = 7;
export const DOMINO_TOTAL_TILES = 28;

/** Timer giliran 20 detik per langkah */
export const DOMINO_TURN_TIME_MS = 20_000;

/** Warna pip kontras per angka agar sangat jelas dibaca di layar HP kecil maupun 3D */
export const DOMINO_PIP_COLORS: Record<DominoPip, string> = {
  0: '#94A3B8',
  1: '#DC2626', // Merah menyala
  2: '#2563EB', // Biru royal
  3: '#15803D', // Hijau zamrud
  4: '#D97706', // Oranye-amber hangat
  5: '#7C3AED', // Ungu elegan
  6: '#0F172A', // Hitam-obsidian pekat
};

export const DOMINO_SEAT_LABELS_ID: Record<SeatIndex, string> = {
  0: 'Kursi 1 (Selatan)',
  1: 'Kursi 2 (Timur)',
  2: 'Kursi 3 (Utara)',
  3: 'Kursi 4 (Barat)',
};

export const DOMINO_CPU_DIFFICULTY_DESCRIPTIONS: Record<CpuDifficulty, string> = {
  easy: 'Memilih langkah valid secara acak. Cocok untuk pemula belajar alur Domino Gaple.',
  medium:
    'Mengutamakan buang batu bernilai pip besar lebih awal agar tidak terbebani saat terjadi Gaple.',
  hard: 'Menghitung angka yang sudah keluar di meja, menjaga variasi angka di tangan, dan menghindari terjebak balak mati.',
  unbeatable:
    'Melacak angka yang dilewati lawan, memblokir angka kuat lawan, mengamankan balak, dan memaksa deadlock (Gaple) yang menguntungkan.',
};
