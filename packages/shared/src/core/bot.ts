export type CpuDifficulty = 'easy' | 'medium' | 'hard' | 'unbeatable';

export const CPU_DIFFICULTIES: readonly CpuDifficulty[] = [
  'easy',
  'medium',
  'hard',
  'unbeatable',
] as const;

export interface CpuDifficultyMeta {
  id: CpuDifficulty;
  label: string;
  shortLabel: string;
  description: string;
  accentColor: string;
}

export const CPU_DIFFICULTY_META: Record<CpuDifficulty, CpuDifficultyMeta> = {
  easy: {
    id: 'easy',
    label: 'Mudah (Easy)',
    shortLabel: 'Easy',
    description: 'Santai — membuang ubin acak dan jarang mengklaim Pong/Chow.',
    accentColor: '#34d399',
  },
  medium: {
    id: 'medium',
    label: 'Sedang (Medium)',
    shortLabel: 'Medium',
    description: 'Seimbang — mempertahankan pasangan/urutan dan mengambil Pong/Hu.',
    accentColor: '#fbbf24',
  },
  hard: {
    id: 'hard',
    label: 'Sulit (Hard)',
    shortLabel: 'Hard',
    description: 'Taktis — menghitung shanten (jarak menuju menang) untuk efisiensi maksimal.',
    accentColor: '#f97316',
  },
  unbeatable: {
    id: 'unbeatable',
    label: 'Tak Terkalahkan (Unbeatable)',
    shortLabel: 'Unbeatable',
    description: 'Grandmaster — optimasi shanten, ukeire tersisa, dan pertahanan ubin berbahaya.',
    accentColor: '#f43f5e',
  },
};

/**
 * Antarmuka strategi Bot modular lintas game untuk platform 3DGamesRepos.
 */
export interface IBotStrategy<TState, TAction> {
  readonly difficulty: CpuDifficulty;
  decideAction(state: TState): TAction;
}
