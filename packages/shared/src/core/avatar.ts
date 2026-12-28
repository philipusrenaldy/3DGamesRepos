export type HairStyle = 'short' | 'parted' | 'spiky' | 'ponytail' | 'bald';

export type FaceExpression = 'cheerful' | 'relaxed' | 'cool' | 'mustache';

export type OutfitStyle = 'tshirt' | 'vest' | 'jacket' | 'hoodie';

export type HeadAccessory =
  | 'none'
  | 'sunglasses'
  | 'round_glasses'
  | 'fedora'
  | 'beanie'
  | 'crown';

export interface AvatarConfig {
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  faceExpression: FaceExpression;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  pantsColor: string;
  accessory: HeadAccessory;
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
  '#2D3748',
  '#D96B43',
  '#2A8B8B',
  '#ECE5D8',
] as const;

export const AVATAR_PANTS_COLORS = [
  '#2C3545',
  '#1F242D',
  '#5C4838',
  '#8C765C',
  '#3A4F41',
  '#4A2E35',
  '#D8CEBC',
] as const;

export const HAIR_STYLES: ReadonlyArray<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'Pendek' },
  { id: 'parted', label: 'Belah Tengah' },
  { id: 'spiky', label: 'Spiky' },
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
  { id: 'vest', label: 'Rompi Kasino' },
  { id: 'jacket', label: 'Jaket' },
  { id: 'hoodie', label: 'Hoodie' },
] as const;

export const HEAD_ACCESSORIES: ReadonlyArray<{ id: HeadAccessory; label: string }> = [
  { id: 'none', label: 'Tanpa Aksesoris' },
  { id: 'sunglasses', label: 'Kacamata Hitam' },
  { id: 'round_glasses', label: 'Kacamata Bulat' },
  { id: 'fedora', label: 'Topi Fedora' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'crown', label: 'Mahkota' },
] as const;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  skinColor: '#F5CFAF',
  hairStyle: 'parted',
  hairColor: '#2B211A',
  faceExpression: 'cheerful',
  outfitStyle: 'vest',
  outfitColor: '#1E6B52',
  pantsColor: '#2C3545',
  accessory: 'none',
};

const VALID_HAIR_STYLES = new Set<string>(HAIR_STYLES.map((h) => h.id));
const VALID_EXPRESSIONS = new Set<string>(FACE_EXPRESSIONS.map((e) => e.id));
const VALID_OUTFITS = new Set<string>(OUTFIT_STYLES.map((o) => o.id));
const VALID_ACCESSORIES = new Set<string>(HEAD_ACCESSORIES.map((a) => a.id));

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
  const obj = raw as Partial<Record<keyof AvatarConfig, unknown>>;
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
    outfitStyle:
      typeof obj.outfitStyle === 'string' && VALID_OUTFITS.has(obj.outfitStyle)
        ? (obj.outfitStyle as OutfitStyle)
        : DEFAULT_AVATAR_CONFIG.outfitStyle,
    outfitColor: sanitizeHexColor(obj.outfitColor, DEFAULT_AVATAR_CONFIG.outfitColor),
    pantsColor: sanitizeHexColor(obj.pantsColor, DEFAULT_AVATAR_CONFIG.pantsColor),
    accessory:
      typeof obj.accessory === 'string' && VALID_ACCESSORIES.has(obj.accessory)
        ? (obj.accessory as HeadAccessory)
        : DEFAULT_AVATAR_CONFIG.accessory,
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
  return {
    skinColor: pick(AVATAR_SKIN_COLORS, rand),
    hairStyle: pick(HAIR_STYLES, rand).id,
    hairColor: pick(AVATAR_HAIR_COLORS, rand),
    faceExpression: pick(FACE_EXPRESSIONS, rand).id,
    outfitStyle: pick(OUTFIT_STYLES, rand).id,
    outfitColor: pick(AVATAR_OUTFIT_COLORS, rand),
    pantsColor: pick(AVATAR_PANTS_COLORS, rand),
    accessory: pick(HEAD_ACCESSORIES, rand).id,
  };
}
