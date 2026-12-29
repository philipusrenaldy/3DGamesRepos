export type AvatarGender = 'male' | 'female';

// Legacy Quaternius part IDs kept for backward compatibility
export type MalePartId =
  | 'Suit'
  | 'Casual_Hoodie'
  | 'Casual_2'
  | 'Beach'
  | 'Punk'
  | 'King';

export type FemalePartId =
  | 'Suit'
  | 'Formal'
  | 'Casual'
  | 'Punk'
  | 'Adventurer'
  | 'Witch';

export type AvatarPartId = MalePartId | FemalePartId;

// Blender Pixar-Style Modular Mesh IDs (exact mesh names inside pixar_modular_character.glb)
export type BlenderHeadId = 'Head_Male' | 'Head_Female';
export type BlenderHairId =
  | 'Hair_SidePart'
  | 'Hair_Spiky'
  | 'Hair_Short'
  | 'Hair_Bob'
  | 'Hair_Ponytail';
export type BlenderTopId =
  | 'Top_Blazer'
  | 'Top_Hoodie'
  | 'Top_CasinoVest'
  | 'Top_Polo'
  | 'Top_Tuxedo';
export type BlenderBottomId =
  | 'Bottom_SlimPants'
  | 'Bottom_Jeans'
  | 'Bottom_Shorts'
  | 'Bottom_Skirt';
export type BlenderShoesId = 'Shoes_Sneakers' | 'Shoes_Loafers';
export type BlenderAccessoryId =
  | 'none'
  | 'Acc_GlassesThick'
  | 'Acc_Sunglasses'
  | 'Acc_Fedora'
  | 'Acc_Crown';

export const BLENDER_CHARACTER_GLB_URL =
  '/models/blender/avatars/pixar_modular_character.glb';

export interface BlenderPartOption<T extends string> {
  id: T;
  label: string;
}

export const BLENDER_HAIR_OPTIONS: readonly BlenderPartOption<BlenderHairId>[] = [
  { id: 'Hair_SidePart', label: 'Belah Samping' },
  { id: 'Hair_Spiky', label: 'Spiky Gaya' },
  { id: 'Hair_Short', label: 'Pendek Rapi' },
  { id: 'Hair_Bob', label: 'Bob Elegan' },
  { id: 'Hair_Ponytail', label: 'Ponytail' },
] as const;

export const BLENDER_TOP_OPTIONS: readonly BlenderPartOption<BlenderTopId>[] = [
  { id: 'Top_Blazer', label: 'Blazer Resort' },
  { id: 'Top_Hoodie', label: 'Hoodie Kasual' },
  { id: 'Top_CasinoVest', label: 'Rompi Kasino' },
  { id: 'Top_Polo', label: 'Polo Santai' },
  { id: 'Top_Tuxedo', label: 'Tuxedo VIP' },
] as const;

export const BLENDER_BOTTOM_OPTIONS: readonly BlenderPartOption<BlenderBottomId>[] = [
  { id: 'Bottom_SlimPants', label: 'Celana Slim' },
  { id: 'Bottom_Jeans', label: 'Jeans Kasual' },
  { id: 'Bottom_Shorts', label: 'Celana Pendek' },
  { id: 'Bottom_Skirt', label: 'Rok Lipit' },
] as const;

export const BLENDER_SHOES_OPTIONS: readonly BlenderPartOption<BlenderShoesId>[] = [
  { id: 'Shoes_Sneakers', label: 'Sneakers 3D' },
  { id: 'Shoes_Loafers', label: 'Loafers Elegan' },
] as const;

export const BLENDER_ACCESSORY_OPTIONS: readonly BlenderPartOption<BlenderAccessoryId>[] = [
  { id: 'none', label: 'Tanpa Aksesoris' },
  { id: 'Acc_GlassesThick', label: 'Kacamata Tebal' },
  { id: 'Acc_Sunglasses', label: 'Kacamata Hitam' },
  { id: 'Acc_Fedora', label: 'Topi Fedora' },
  { id: 'Acc_Crown', label: 'Mahkota VIP' },
] as const;

export interface AvatarColors {
  skin: string;
  hair: string;
  eye: string;
  top: string;
  topInner?: string;
  bottom: string;
  shoes: string;
  accessory?: string;
}

export interface AvatarPartOption {
  id: AvatarPartId;
  label: string;
  headLabel: string;
  topLabel: string;
  bottomLabel: string;
  shoesLabel: string;
  fileName: string;
}

export const MALE_AVATAR_PARTS: readonly AvatarPartOption[] = [
  {
    id: 'Suit',
    label: 'Jas Formal',
    headLabel: 'Belah Samping',
    topLabel: 'Blazer Resort',
    bottomLabel: 'Celana Slim',
    shoesLabel: 'Loafers',
    fileName: 'Suit.gltf',
  },
  {
    id: 'Casual_Hoodie',
    label: 'Hoodie Kasual',
    headLabel: 'Spiky Gaya',
    topLabel: 'Hoodie Kasual',
    bottomLabel: 'Jeans Kasual',
    shoesLabel: 'Sneakers',
    fileName: 'Casual_Hoodie.gltf',
  },
  {
    id: 'Casual_2',
    label: 'Kasual Polo',
    headLabel: 'Pendek Rapi',
    topLabel: 'Polo Santai',
    bottomLabel: 'Jeans Kasual',
    shoesLabel: 'Sneakers',
    fileName: 'Casual_2.gltf',
  },
  {
    id: 'Beach',
    label: 'Pantai Resort',
    headLabel: 'Gaya Resort',
    topLabel: 'Polo Santai',
    bottomLabel: 'Celana Pendek',
    shoesLabel: 'Sneakers',
    fileName: 'Beach.gltf',
  },
  {
    id: 'Punk',
    label: 'Kasino VIP',
    headLabel: 'Spiky Gaya',
    topLabel: 'Rompi Kasino',
    bottomLabel: 'Celana Slim',
    shoesLabel: 'Loafers',
    fileName: 'Punk.gltf',
  },
  {
    id: 'King',
    label: 'Raja VIP',
    headLabel: 'Mahkota VIP',
    topLabel: 'Tuxedo VIP',
    bottomLabel: 'Celana Slim',
    shoesLabel: 'Loafers',
    fileName: 'King.gltf',
  },
] as const;

export const FEMALE_AVATAR_PARTS: readonly AvatarPartOption[] = [
  {
    id: 'Suit',
    label: 'Blazer Bisnis',
    headLabel: 'Bob Elegan',
    topLabel: 'Blazer Resort',
    bottomLabel: 'Celana Slim',
    shoesLabel: 'Loafers',
    fileName: 'Suit.gltf',
  },
  {
    id: 'Formal',
    label: 'Gaun Formal',
    headLabel: 'Ponytail',
    topLabel: 'Tuxedo VIP',
    bottomLabel: 'Rok Lipit',
    shoesLabel: 'Loafers',
    fileName: 'Formal.gltf',
  },
  {
    id: 'Casual',
    label: 'Kasual Santai',
    headLabel: 'Ponytail',
    topLabel: 'Hoodie Kasual',
    bottomLabel: 'Jeans Kasual',
    shoesLabel: 'Sneakers',
    fileName: 'Casual.gltf',
  },
  {
    id: 'Punk',
    label: 'Kasino Stylish',
    headLabel: 'Spiky Gaya',
    topLabel: 'Rompi Kasino',
    bottomLabel: 'Rok Lipit',
    shoesLabel: 'Sneakers',
    fileName: 'Punk.gltf',
  },
  {
    id: 'Adventurer',
    label: 'Resort Santai',
    headLabel: 'Bob Elegan',
    topLabel: 'Polo Santai',
    bottomLabel: 'Celana Pendek',
    shoesLabel: 'Sneakers',
    fileName: 'Adventurer.gltf',
  },
  {
    id: 'Witch',
    label: 'Ratu VIP',
    headLabel: 'Mahkota VIP',
    topLabel: 'Blazer Resort',
    bottomLabel: 'Rok Lipit',
    shoesLabel: 'Loafers',
    fileName: 'Witch.gltf',
  },
] as const;

export function getAvatarPartsForGender(gender: AvatarGender): readonly AvatarPartOption[] {
  return gender === 'female' ? FEMALE_AVATAR_PARTS : MALE_AVATAR_PARTS;
}

export function getAvatarModelUrl(_gender: AvatarGender, _partId: AvatarPartId): string {
  return BLENDER_CHARACTER_GLB_URL;
}

// Legacy type aliases kept exported for backward compatibility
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
  gender: AvatarGender;
  headId: AvatarPartId;
  topId: AvatarPartId;
  bottomId: AvatarPartId;
  shoesId: AvatarPartId;
  colors: AvatarColors;

  // Blender Pixar-style modular mesh selections
  hairId?: BlenderHairId;
  blenderTopId?: BlenderTopId;
  blenderBottomId?: BlenderBottomId;
  blenderShoesId?: BlenderShoesId;
  accessoryId?: BlenderAccessoryId;

  // Legacy fields kept synchronized for backward compatibility
  skinColor?: string;
  hairColor?: string;
  outfitColor?: string;
  pantsColor?: string;
  shoeColor?: string;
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
  '#D4A44C',
  '#A63A2B',
  '#E8E2D6',
  '#2F528F',
  '#8E3B7D',
] as const;

export const AVATAR_EYE_COLORS = [
  '#201916',
  '#4A2E1B',
  '#1D4E89',
  '#1E6B52',
  '#6B3FA0',
  '#8B4513',
  '#3B7A8C',
  '#A63A2B',
] as const;

export const AVATAR_OUTFIT_COLORS = [
  '#1E6B52',
  '#1F4E8C',
  '#9E2A2B',
  '#C98A2C',
  '#4C3A6B',
  '#1E242E',
  '#D96B43',
  '#237C7C',
  '#ECE5D8',
  '#A83E6B',
] as const;

export const AVATAR_TOP_INNER_COLORS = [
  '#F5F2EB',
  '#E8DEC8',
  '#D5E5F5',
  '#F9D6DC',
  '#242830',
  '#F7E4B4',
] as const;

export const AVATAR_PANTS_COLORS = [
  '#2C3545',
  '#1A1E26',
  '#2E517A',
  '#5C4838',
  '#8C765C',
  '#3A4F41',
  '#5B2E38',
  '#D8CEBC',
] as const;

export const AVATAR_SHOE_COLORS = [
  '#1F3A60',
  '#16181D',
  '#F3EFE8',
  '#8B2635',
  '#2B211B',
  '#9C6644',
  '#C59B27',
  '#1B5E47',
] as const;

export const AVATAR_ACCESSORY_COLORS = [
  '#1B1D24',
  '#4E3424',
  '#B8860B',
  '#8B1E2E',
  '#1F4E8C',
  '#ECE7DD',
] as const;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Casual_Hoodie',
  hairId: 'Hair_SidePart',
  blenderTopId: 'Top_Blazer',
  blenderBottomId: 'Bottom_SlimPants',
  blenderShoesId: 'Shoes_Sneakers',
  accessoryId: 'Acc_GlassesThick',
  colors: {
    skin: '#F5CFAF',
    hair: '#4A3123',
    eye: '#1D4E89',
    top: '#1E6B52',
    topInner: '#F5F2EB',
    bottom: '#2C3545',
    shoes: '#1F3A60',
    accessory: '#1B1D24',
  },
  skinColor: '#F5CFAF',
  hairColor: '#4A3123',
  outfitColor: '#1E6B52',
  pantsColor: '#2C3545',
  shoeColor: '#1F3A60',
};

const VALID_MALE_IDS = new Set<string>(MALE_AVATAR_PARTS.map((p) => p.id));
const VALID_FEMALE_IDS = new Set<string>(FEMALE_AVATAR_PARTS.map((p) => p.id));
const VALID_HAIR_IDS = new Set<string>(BLENDER_HAIR_OPTIONS.map((p) => p.id));
const VALID_BTOP_IDS = new Set<string>(BLENDER_TOP_OPTIONS.map((p) => p.id));
const VALID_BBOTTOM_IDS = new Set<string>(BLENDER_BOTTOM_OPTIONS.map((p) => p.id));
const VALID_BSHOES_IDS = new Set<string>(BLENDER_SHOES_OPTIONS.map((p) => p.id));
const VALID_ACC_IDS = new Set<string>(BLENDER_ACCESSORY_OPTIONS.map((p) => p.id));

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

export function mapPartBetweenGenders(
  partId: AvatarPartId,
  targetGender: AvatarGender
): AvatarPartId {
  const validSet = targetGender === 'female' ? VALID_FEMALE_IDS : VALID_MALE_IDS;
  if (validSet.has(partId)) return partId;

  if (targetGender === 'female') {
    switch (partId) {
      case 'Casual_Hoodie':
      case 'Casual_2':
        return 'Casual';
      case 'Beach':
        return 'Formal';
      case 'King':
        return 'Witch';
      default:
        return 'Suit';
    }
  } else {
    switch (partId) {
      case 'Casual':
        return 'Casual_Hoodie';
      case 'Formal':
        return 'Suit';
      case 'Adventurer':
        return 'Casual_2';
      case 'Witch':
        return 'King';
      default:
        return 'Suit';
    }
  }
}

function sanitizePartId(
  raw: unknown,
  gender: AvatarGender,
  fallback: AvatarPartId
): AvatarPartId {
  const validSet = gender === 'female' ? VALID_FEMALE_IDS : VALID_MALE_IDS;
  if (typeof raw === 'string' && validSet.has(raw)) {
    return raw as AvatarPartId;
  }
  if (typeof raw === 'string' && (VALID_MALE_IDS.has(raw) || VALID_FEMALE_IDS.has(raw))) {
    return mapPartBetweenGenders(raw as AvatarPartId, gender);
  }
  return validSet.has(fallback) ? fallback : 'Suit';
}

function mapLegacyToHair(
  headId: AvatarPartId,
  gender: AvatarGender,
  legacyHairStyle?: unknown
): BlenderHairId {
  if (typeof legacyHairStyle === 'string') {
    switch (legacyHairStyle) {
      case 'spiky':
        return 'Hair_Spiky';
      case 'short':
      case 'bald':
        return 'Hair_Short';
      case 'bob':
        return 'Hair_Bob';
      case 'ponytail':
      case 'wavy':
        return 'Hair_Ponytail';
      case 'parted':
        return 'Hair_SidePart';
    }
  }
  if (gender === 'female') {
    if (headId === 'Suit' || headId === 'Adventurer') return 'Hair_Bob';
    if (headId === 'Punk') return 'Hair_Spiky';
    return 'Hair_Ponytail';
  }
  if (headId === 'Punk' || headId === 'Casual_Hoodie') return 'Hair_Spiky';
  if (headId === 'Casual_2' || headId === 'Beach') return 'Hair_Short';
  return 'Hair_SidePart';
}

function mapLegacyToTop(topId: AvatarPartId, legacyOutfitStyle?: unknown): BlenderTopId {
  if (typeof legacyOutfitStyle === 'string') {
    switch (legacyOutfitStyle) {
      case 'hoodie':
      case 'bomber':
      case 'sweater':
        return 'Top_Hoodie';
      case 'polo':
      case 'tshirt':
        return 'Top_Polo';
      case 'vest':
      case 'batik':
        return 'Top_CasinoVest';
      case 'tuxedo':
        return 'Top_Tuxedo';
      case 'shirt_tie':
        return 'Top_Blazer';
    }
  }
  switch (topId) {
    case 'Casual_Hoodie':
    case 'Casual':
      return 'Top_Hoodie';
    case 'Casual_2':
    case 'Beach':
    case 'Adventurer':
      return 'Top_Polo';
    case 'Punk':
      return 'Top_CasinoVest';
    case 'King':
    case 'Formal':
      return 'Top_Tuxedo';
    default:
      return 'Top_Blazer';
  }
}

function mapLegacyToBottom(
  bottomId: AvatarPartId,
  gender: AvatarGender,
  legacyBottomStyle?: unknown
): BlenderBottomId {
  if (typeof legacyBottomStyle === 'string') {
    switch (legacyBottomStyle) {
      case 'skirt':
        return 'Bottom_Skirt';
      case 'shorts':
        return 'Bottom_Shorts';
      case 'jeans':
        return 'Bottom_Jeans';
      case 'formal_pants':
        return 'Bottom_SlimPants';
    }
  }
  if (bottomId === 'Formal' || bottomId === 'Witch') return 'Bottom_Skirt';
  if (bottomId === 'Beach' || bottomId === 'Adventurer') return 'Bottom_Shorts';
  if (bottomId === 'Casual_Hoodie' || bottomId === 'Casual_2' || bottomId === 'Casual') {
    return 'Bottom_Jeans';
  }
  return gender === 'female' && bottomId === 'Punk' ? 'Bottom_Skirt' : 'Bottom_SlimPants';
}

function mapLegacyToShoes(shoesId: AvatarPartId): BlenderShoesId {
  if (shoesId === 'Suit' || shoesId === 'Formal' || shoesId === 'King' || shoesId === 'Witch') {
    return 'Shoes_Loafers';
  }
  return 'Shoes_Sneakers';
}

function mapLegacyToAccessory(
  headId: AvatarPartId,
  legacyEyewear?: unknown,
  legacyHeadwear?: unknown
): BlenderAccessoryId {
  if (typeof legacyHeadwear === 'string') {
    if (legacyHeadwear === 'crown') return 'Acc_Crown';
    if (legacyHeadwear === 'fedora') return 'Acc_Fedora';
  }
  if (typeof legacyEyewear === 'string') {
    if (legacyEyewear === 'aviator') return 'Acc_Sunglasses';
    if (
      legacyEyewear === 'round_glasses' ||
      legacyEyewear === 'square_glasses' ||
      legacyEyewear === 'monocle'
    ) {
      return 'Acc_GlassesThick';
    }
  }
  if (headId === 'King' || headId === 'Witch') return 'Acc_Crown';
  if (headId === 'Beach') return 'Acc_Sunglasses';
  return 'none';
}

export function sanitizeAvatarConfig(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AVATAR_CONFIG,
      colors: { ...DEFAULT_AVATAR_CONFIG.colors },
    };
  }
  const obj = raw as Record<string, unknown>;
  const gender: AvatarGender = obj.gender === 'female' ? 'female' : 'male';
  const rawColors =
    obj.colors && typeof obj.colors === 'object'
      ? (obj.colors as Record<string, unknown>)
      : {};

  const skin = sanitizeHexColor(
    rawColors.skin ?? obj.skinColor,
    DEFAULT_AVATAR_CONFIG.colors.skin
  );
  const hair = sanitizeHexColor(
    rawColors.hair ?? obj.hairColor,
    DEFAULT_AVATAR_CONFIG.colors.hair
  );
  const eye = sanitizeHexColor(rawColors.eye, DEFAULT_AVATAR_CONFIG.colors.eye);
  const top = sanitizeHexColor(
    rawColors.top ?? obj.outfitColor,
    DEFAULT_AVATAR_CONFIG.colors.top
  );
  const topInner = sanitizeHexColor(
    rawColors.topInner,
    DEFAULT_AVATAR_CONFIG.colors.topInner ?? '#F5F2EB'
  );
  const bottom = sanitizeHexColor(
    rawColors.bottom ?? obj.pantsColor,
    DEFAULT_AVATAR_CONFIG.colors.bottom
  );
  const shoes = sanitizeHexColor(
    rawColors.shoes ?? obj.shoeColor,
    DEFAULT_AVATAR_CONFIG.colors.shoes
  );
  const accessory = sanitizeHexColor(
    rawColors.accessory,
    DEFAULT_AVATAR_CONFIG.colors.accessory ?? '#1B1D24'
  );

  const headId = sanitizePartId(obj.headId, gender, 'Suit');
  const topId = sanitizePartId(obj.topId, gender, 'Suit');
  const bottomId = sanitizePartId(obj.bottomId, gender, 'Suit');
  const shoesId = sanitizePartId(obj.shoesId, gender, 'Casual_Hoodie');

  const hairId: BlenderHairId =
    typeof obj.hairId === 'string' && VALID_HAIR_IDS.has(obj.hairId)
      ? (obj.hairId as BlenderHairId)
      : mapLegacyToHair(headId, gender, obj.hairStyle);

  const blenderTopId: BlenderTopId =
    typeof obj.blenderTopId === 'string' && VALID_BTOP_IDS.has(obj.blenderTopId)
      ? (obj.blenderTopId as BlenderTopId)
      : mapLegacyToTop(topId, obj.outfitStyle);

  const blenderBottomId: BlenderBottomId =
    typeof obj.blenderBottomId === 'string' && VALID_BBOTTOM_IDS.has(obj.blenderBottomId)
      ? (obj.blenderBottomId as BlenderBottomId)
      : mapLegacyToBottom(bottomId, gender, obj.bottomStyle);

  const blenderShoesId: BlenderShoesId =
    typeof obj.blenderShoesId === 'string' && VALID_BSHOES_IDS.has(obj.blenderShoesId)
      ? (obj.blenderShoesId as BlenderShoesId)
      : mapLegacyToShoes(shoesId);

  const accessoryId: BlenderAccessoryId =
    typeof obj.accessoryId === 'string' && VALID_ACC_IDS.has(obj.accessoryId)
      ? (obj.accessoryId as BlenderAccessoryId)
      : mapLegacyToAccessory(headId, obj.eyewear, obj.headwear);

  return {
    gender,
    headId,
    topId,
    bottomId,
    shoesId,
    hairId,
    blenderTopId,
    blenderBottomId,
    blenderShoesId,
    accessoryId,
    colors: { skin, hair, eye, top, topInner, bottom, shoes, accessory },
    skinColor: skin,
    hairColor: hair,
    outfitColor: top,
    pantsColor: bottom,
    shoeColor: shoes,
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

export function generateRandomAvatarConfig(
  seed?: string,
  forcedGender?: AvatarGender
): AvatarConfig {
  const rand = createPrng(seed);
  const gender: AvatarGender = forcedGender ?? (rand() < 0.5 ? 'male' : 'female');
  const pool = getAvatarPartsForGender(gender);

  const headId = pick(pool, rand).id;
  const topId = pick(pool, rand).id;
  const bottomId = pick(pool, rand).id;
  const shoesId = pick(pool, rand).id;

  const hairPool: readonly BlenderHairId[] =
    gender === 'female'
      ? ['Hair_Bob', 'Hair_Ponytail', 'Hair_SidePart']
      : ['Hair_SidePart', 'Hair_Spiky', 'Hair_Short'];
  const bottomPool: readonly BlenderBottomId[] =
    gender === 'female'
      ? ['Bottom_SlimPants', 'Bottom_Jeans', 'Bottom_Shorts', 'Bottom_Skirt']
      : ['Bottom_SlimPants', 'Bottom_Jeans', 'Bottom_Shorts'];

  const hairId = pick(hairPool, rand);
  const blenderTopId = pick(BLENDER_TOP_OPTIONS, rand).id;
  const blenderBottomId = pick(bottomPool, rand);
  const blenderShoesId = pick(BLENDER_SHOES_OPTIONS, rand).id;
  const accessoryId =
    rand() < 0.45 ? pick(BLENDER_ACCESSORY_OPTIONS, rand).id : 'none';

  const skin = pick(AVATAR_SKIN_COLORS, rand);
  const hair = pick(AVATAR_HAIR_COLORS, rand);
  const eye = pick(AVATAR_EYE_COLORS, rand);
  const top = pick(AVATAR_OUTFIT_COLORS, rand);
  const topInner = pick(AVATAR_TOP_INNER_COLORS, rand);
  const bottom = pick(AVATAR_PANTS_COLORS, rand);
  const shoes = pick(AVATAR_SHOE_COLORS, rand);
  const accessory = pick(AVATAR_ACCESSORY_COLORS, rand);

  return {
    gender,
    headId,
    topId,
    bottomId,
    shoesId,
    hairId,
    blenderTopId,
    blenderBottomId,
    blenderShoesId,
    accessoryId,
    colors: { skin, hair, eye, top, topInner, bottom, shoes, accessory },
    skinColor: skin,
    hairColor: hair,
    outfitColor: top,
    pantsColor: bottom,
    shoeColor: shoes,
  };
}
