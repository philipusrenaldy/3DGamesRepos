export type HairStyle =
  | 'short'
  | 'parted'
  | 'spiky'
  | 'bob'
  | 'wavy'
  | 'ponytail'
  | 'bald';

export type FaceExpression = 'cheerful' | 'relaxed' | 'cool' | 'mustache';

export type OutfitStyle =
  | 'tshirt'
  | 'polo'
  | 'shirt_tie'
  | 'vest'
  | 'tuxedo'
  | 'bomber'
  | 'hoodie'
  | 'sweater'
  | 'batik';

export type BottomStyle = 'formal_pants' | 'jeans' | 'shorts' | 'skirt';

export type EyewearAccessory =
  | 'none'
  | 'aviator'
  | 'round_glasses'
  | 'square_glasses'
  | 'monocle';

export type HeadwearAccessory =
  | 'none'
  | 'fedora'
  | 'beanie'
  | 'baseball_cap'
  | 'crown'
  | 'headphones';

export interface AvatarConfig {
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  faceExpression: FaceExpression;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  bottomStyle: BottomStyle;
  pantsColor: string;
  shoeColor: string;
  eyewear: EyewearAccessory;
  headwear: HeadwearAccessory;
}

export const AVATAR_SKIN_COLORS = [
  '#FCE3D2',
  '#F5CFAF',
  '#E8B48A',
  '#D69A6B',
  '#B67A4F',
  '#8D5534',
  '#633B24',
  '#F9D7C2',
] as const;

export const AVATAR_HAIR_COLORS = [
  '#1F1B18',
  '#4A3123',
  '#7A4B2A',
  '#C8964B',
  '#A63A2B',
  '#E5DFD3',
  '#2F528F',
  '#6E3B7D',
] as const;

export const AVATAR_OUTFIT_COLORS = [
  '#1E6B52',
  '#1F4E8C',
  '#9E2A2B',
  '#C98A2C',
  '#4C3A6B',
  '#262D38',
  '#D96B43',
  '#237C7C',
  '#ECE5D8',
  '#7D3C5C',
] as const;

export const AVATAR_PANTS_COLORS = [
  '#2C3545',
  '#1F242D',
  '#2E517A',
  '#5C4838',
  '#8C765C',
  '#3A4F41',
  '#5B2E38',
  '#D8CEBC',
] as const;

export const AVATAR_SHOE_COLORS = [
  '#2B211B',
  '#1C1D21',
  '#F3EFE8',
  '#8B2635',
  '#1F3A60',
  '#9C6644',
  '#C59B27',
  '#1B5E47',
] as const;

export const HAIR_STYLES: ReadonlyArray<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'Pendek Rapi' },
  { id: 'parted', label: 'Belah Tengah' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'bob', label: 'Bob' },
  { id: 'wavy', label: 'Panjang Bergelombang' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'bald', label: 'Botak' },
] as const;

export const FACE_EXPRESSIONS: ReadonlyArray<{ id: FaceExpression; label: string }> = [
  { id: 'cheerful', label: 'Ceria' },
  { id: 'relaxed', label: 'Santai' },
  { id: 'cool', label: 'Keren' },
  { id: 'mustache', label: 'Berkumis' },
] as const;

export const OUTFIT_STYLES: ReadonlyArray<{ id: OutfitStyle; label: string }> = [
  { id: 'tshirt', label: 'Kaos' },
  { id: 'polo', label: 'Polo Shirt' },
  { id: 'shirt_tie', label: 'Kemeja + Dasi' },
  { id: 'vest', label: 'Rompi Kasino' },
  { id: 'tuxedo', label: 'Jas Tuxedo VIP' },
  { id: 'bomber', label: 'Jaket Bomber' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'sweater', label: 'Sweater' },
  { id: 'batik', label: 'Batik Modern' },
] as const;

export const BOTTOM_STYLES: ReadonlyArray<{ id: BottomStyle; label: string }> = [
  { id: 'formal_pants', label: 'Celana Formal' },
  { id: 'jeans', label: 'Celana Jeans' },
  { id: 'shorts', label: 'Celana Pendek' },
  { id: 'skirt', label: 'Rok' },
] as const;

export const EYEWEAR_ACCESSORIES: ReadonlyArray<{ id: EyewearAccessory; label: string }> = [
  { id: 'none', label: 'Tanpa Kacamata' },
  { id: 'aviator', label: 'Kacamata Hitam Aviator' },
  { id: 'round_glasses', label: 'Kacamata Bulat' },
  { id: 'square_glasses', label: 'Kacamata Kotak Modern' },
  { id: 'monocle', label: 'Monokel' },
] as const;

export const HEADWEAR_ACCESSORIES: ReadonlyArray<{ id: HeadwearAccessory; label: string }> = [
  { id: 'none', label: 'Tanpa Topi' },
  { id: 'fedora', label: 'Topi Fedora' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'baseball_cap', label: 'Topi Baseball' },
  { id: 'crown', label: 'Mahkota Emas' },
  { id: 'headphones', label: 'Headphone' },
] as const;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skinColor: '#F5CFAF',
  hairStyle: 'parted',
  hairColor: '#2B211A',
  faceExpression: 'cheerful',
  outfitStyle: 'vest',
  outfitColor: '#1E6B52',
  bottomStyle: 'formal_pants',
  pantsColor: '#2C3545',
  shoeColor: '#2B211B',
  eyewear: 'none',
  headwear: 'none',
};

const VALID_HAIR_STYLES = new Set<string>(HAIR_STYLES.map((h) => h.id));
const VALID_EXPRESSIONS = new Set<string>(FACE_EXPRESSIONS.map((e) => e.id));
const VALID_OUTFITS = new Set<string>(OUTFIT_STYLES.map((o) => o.id));
const VALID_BOTTOMS = new Set<string>(BOTTOM_STYLES.map((b) => b.id));
const VALID_EYEWEAR = new Set<string>(EYEWEAR_ACCESSORIES.map((a) => a.id));
const VALID_HEADWEAR = new Set<string>(HEADWEAR_ACCESSORIES.map((a) => a.id));

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

export function sanitizeAvatarConfig(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AVATAR_CONFIG };
  }
  const obj = raw as Record<string, unknown>;

  // Migrasi mulus gaya pakaian lama ('jacket' -> 'bomber')
  let rawOutfit = typeof obj.outfitStyle === 'string' ? obj.outfitStyle : '';
  if (rawOutfit === 'jacket') rawOutfit = 'bomber';

  // Migrasi mulus aksesoris lama (slot tunggal `accessory` -> 2 slot independen `eyewear` + `headwear`)
  let eyewear: EyewearAccessory = DEFAULT_AVATAR_CONFIG.eyewear;
  let headwear: HeadwearAccessory = DEFAULT_AVATAR_CONFIG.headwear;

  if (typeof obj.eyewear === 'string' && VALID_EYEWEAR.has(obj.eyewear)) {
    eyewear = obj.eyewear as EyewearAccessory;
  } else if (typeof obj.accessory === 'string') {
    if (obj.accessory === 'sunglasses') eyewear = 'aviator';
    else if (obj.accessory === 'round_glasses') eyewear = 'round_glasses';
  }

  if (typeof obj.headwear === 'string' && VALID_HEADWEAR.has(obj.headwear)) {
    headwear = obj.headwear as HeadwearAccessory;
  } else if (typeof obj.accessory === 'string') {
    if (
      obj.accessory === 'fedora' ||
      obj.accessory === 'beanie' ||
      obj.accessory === 'crown'
    ) {
      headwear = obj.accessory as HeadwearAccessory;
    }
  }

  return {
    skinColor: sanitizeHexColor(obj.skinColor, DEFAULT_AVATAR_CONFIG.skinColor),
    hairStyle:
      typeof obj.hairStyle === 'string' && VALID_HAIR_STYLES.has(obj.hairStyle)
        ? (obj.hairStyle as HairStyle)
        : DEFAULT_AVATAR_CONFIG.hairStyle,
    hairColor: sanitizeHexColor(obj.hairColor, DEFAULT_AVATAR_CONFIG.hairColor),
    faceExpression:
      typeof obj.faceExpression === 'string' && VALID_EXPRESSIONS.has(obj.faceExpression)
        ? (obj.faceExpression as FaceExpression)
        : DEFAULT_AVATAR_CONFIG.faceExpression,
    outfitStyle: VALID_OUTFITS.has(rawOutfit)
      ? (rawOutfit as OutfitStyle)
      : DEFAULT_AVATAR_CONFIG.outfitStyle,
    outfitColor: sanitizeHexColor(obj.outfitColor, DEFAULT_AVATAR_CONFIG.outfitColor),
    bottomStyle:
      typeof obj.bottomStyle === 'string' && VALID_BOTTOMS.has(obj.bottomStyle)
        ? (obj.bottomStyle as BottomStyle)
        : DEFAULT_AVATAR_CONFIG.bottomStyle,
    pantsColor: sanitizeHexColor(obj.pantsColor, DEFAULT_AVATAR_CONFIG.pantsColor),
    shoeColor: sanitizeHexColor(obj.shoeColor, DEFAULT_AVATAR_CONFIG.shoeColor),
    eyewear,
    headwear,
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seedStr?: string): () => number {
  if (!seedStr) {
    return () => Math.random();
  }
  let state = hashString(seedStr) || 123456789;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function pick<T>(arr: readonly T[], nextRand: () => number): T {
  return arr[Math.floor(nextRand() * arr.length) % arr.length];
}

export function generateRandomAvatarConfig(seed?: string): AvatarConfig {
  const rand = createPrng(seed);
  const eyewear =
    rand() < 0.45 ? 'none' : pick(EYEWEAR_ACCESSORIES.slice(1), rand).id;
  const headwear =
    rand() < 0.45 ? 'none' : pick(HEADWEAR_ACCESSORIES.slice(1), rand).id;

  return {
    skinColor: pick(AVATAR_SKIN_COLORS, rand),
    hairStyle: pick(HAIR_STYLES, rand).id,
    hairColor: pick(AVATAR_HAIR_COLORS, rand),
    faceExpression: pick(FACE_EXPRESSIONS, rand).id,
    outfitStyle: pick(OUTFIT_STYLES, rand).id,
    outfitColor: pick(AVATAR_OUTFIT_COLORS, rand),
    bottomStyle: pick(BOTTOM_STYLES, rand).id,
    pantsColor: pick(AVATAR_PANTS_COLORS, rand),
    shoeColor: pick(AVATAR_SHOE_COLORS, rand),
    eyewear,
    headwear,
  };
}
