export type AvatarGender = 'male' | 'female';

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

export interface AvatarColors {
  skin: string;
  hair: string;
  eye: string;
  top: string;
  bottom: string;
  shoes: string;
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
    headLabel: 'Rapi Klimis',
    topLabel: 'Jas & Dasi',
    bottomLabel: 'Celana Bahan',
    shoesLabel: 'Pantofel',
    fileName: 'Suit.gltf',
  },
  {
    id: 'Casual_Hoodie',
    label: 'Hoodie Kasual',
    headLabel: 'Rambut Santai',
    topLabel: 'Hoodie Santai',
    bottomLabel: 'Jeans Kasual',
    shoesLabel: 'Sneakers',
    fileName: 'Casual_Hoodie.gltf',
  },
  {
    id: 'Casual_2',
    label: 'Kasual 2',
    headLabel: 'Belah Samping',
    topLabel: 'Kaos Santai',
    bottomLabel: 'Jeans Biru',
    shoesLabel: 'Sepatu Kets',
    fileName: 'Casual_2.gltf',
  },
  {
    id: 'Beach',
    label: 'Pantai Resort',
    headLabel: 'Gaya Resort',
    topLabel: 'Kemeja Pantai',
    bottomLabel: 'Celana Pendek',
    shoesLabel: 'Sandal Pantai',
    fileName: 'Beach.gltf',
  },
  {
    id: 'Punk',
    label: 'Punk Rock',
    headLabel: 'Mohawk Punk',
    topLabel: 'Jaket Punk',
    bottomLabel: 'Celana Street',
    shoesLabel: 'Boots Punk',
    fileName: 'Punk.gltf',
  },
  {
    id: 'King',
    label: 'Raja VIP',
    headLabel: 'Mahkota Raja',
    topLabel: 'Jubah Kerajaan',
    bottomLabel: 'Celana Zirah',
    shoesLabel: 'Boots Zirah',
    fileName: 'King.gltf',
  },
] as const;

export const FEMALE_AVATAR_PARTS: readonly AvatarPartOption[] = [
  {
    id: 'Suit',
    label: 'Blazer Bisnis',
    headLabel: 'Bob Elegan',
    topLabel: 'Blazer & Kemeja',
    bottomLabel: 'Celana Formal',
    shoesLabel: 'Heels Formal',
    fileName: 'Suit.gltf',
  },
  {
    id: 'Formal',
    label: 'Gaun Formal',
    headLabel: 'Sanggul Merah',
    topLabel: 'Atasan Pesta',
    bottomLabel: 'Rok Formal',
    shoesLabel: 'Sepatu Pesta',
    fileName: 'Formal.gltf',
  },
  {
    id: 'Casual',
    label: 'Kasual Santai',
    headLabel: 'Ponytail Santai',
    topLabel: 'Kaos Kasual',
    bottomLabel: 'Celana Santai',
    shoesLabel: 'Sneakers',
    fileName: 'Casual.gltf',
  },
  {
    id: 'Punk',
    label: 'Punk Stylish',
    headLabel: 'Rambut Punk',
    topLabel: 'Jaket Punk',
    bottomLabel: 'Celana Punk',
    shoesLabel: 'Boots Punk',
    fileName: 'Punk.gltf',
  },
  {
    id: 'Adventurer',
    label: 'Petualang',
    headLabel: 'Gaya Petualang',
    topLabel: 'Tunik Petualang',
    bottomLabel: 'Celana Petualang',
    shoesLabel: 'Boots Kulit',
    fileName: 'Adventurer.gltf',
  },
  {
    id: 'Witch',
    label: 'Penyihir VIP',
    headLabel: 'Topi Penyihir',
    topLabel: 'Jubah Penyihir',
    bottomLabel: 'Rok Penyihir',
    shoesLabel: 'Boots Penyihir',
    fileName: 'Witch.gltf',
  },
] as const;

export function getAvatarPartsForGender(gender: AvatarGender): readonly AvatarPartOption[] {
  return gender === 'female' ? FEMALE_AVATAR_PARTS : MALE_AVATAR_PARTS;
}

export function getAvatarModelUrl(gender: AvatarGender, partId: AvatarPartId): string {
  const folder = gender === 'female' ? 'modular-women' : 'modular-men';
  return `/models/avatars/${folder}/${partId}.gltf`;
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
  '#2B211B',
  '#16181D',
  '#F3EFE8',
  '#8B2635',
  '#1F3A60',
  '#9C6644',
  '#C59B27',
  '#1B5E47',
] as const;

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#F5CFAF',
    hair: '#2B211A',
    eye: '#201916',
    top: '#1E6B52',
    bottom: '#2C3545',
    shoes: '#2B211B',
  },
  skinColor: '#F5CFAF',
  hairColor: '#2B211A',
  outfitColor: '#1E6B52',
  pantsColor: '#2C3545',
  shoeColor: '#2B211B',
};

const VALID_MALE_IDS = new Set<string>(MALE_AVATAR_PARTS.map((p) => p.id));
const VALID_FEMALE_IDS = new Set<string>(FEMALE_AVATAR_PARTS.map((p) => p.id));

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

  // Migrate legacy flat color fields if colors object is absent
  const skin = sanitizeHexColor(
    rawColors.skin ?? obj.skinColor,
    DEFAULT_AVATAR_CONFIG.colors.skin
  );
  const hair = sanitizeHexColor(
    rawColors.hair ?? obj.hairColor,
    DEFAULT_AVATAR_CONFIG.colors.hair
  );
  const eye = sanitizeHexColor(
    rawColors.eye,
    DEFAULT_AVATAR_CONFIG.colors.eye
  );
  const top = sanitizeHexColor(
    rawColors.top ?? obj.outfitColor,
    DEFAULT_AVATAR_CONFIG.colors.top
  );
  const bottom = sanitizeHexColor(
    rawColors.bottom ?? obj.pantsColor,
    DEFAULT_AVATAR_CONFIG.colors.bottom
  );
  const shoes = sanitizeHexColor(
    rawColors.shoes ?? obj.shoeColor,
    DEFAULT_AVATAR_CONFIG.colors.shoes
  );

  // Map legacy outfitStyle to closest modular part if no modular IDs were saved yet
  let defaultPart: AvatarPartId = 'Suit';
  if (typeof obj.outfitStyle === 'string') {
    if (obj.outfitStyle === 'hoodie') {
      defaultPart = gender === 'female' ? 'Casual' : 'Casual_Hoodie';
    } else if (obj.outfitStyle === 'tshirt' || obj.outfitStyle === 'polo') {
      defaultPart = gender === 'female' ? 'Casual' : 'Casual_2';
    } else if (obj.outfitStyle === 'bomber') {
      defaultPart = 'Punk';
    }
  }
  const defaultHead: AvatarPartId =
    obj.headwear === 'crown' ? (gender === 'female' ? 'Witch' : 'King') : defaultPart;

  const headId = sanitizePartId(obj.headId, gender, defaultHead);
  const topId = sanitizePartId(obj.topId, gender, defaultPart);
  const bottomId = sanitizePartId(obj.bottomId, gender, defaultPart);
  const shoesId = sanitizePartId(obj.shoesId, gender, defaultPart);

  return {
    gender,
    headId,
    topId,
    bottomId,
    shoesId,
    colors: { skin, hair, eye, top, bottom, shoes },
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

  const skin = pick(AVATAR_SKIN_COLORS, rand);
  const hair = pick(AVATAR_HAIR_COLORS, rand);
  const eye = pick(AVATAR_EYE_COLORS, rand);
  const top = pick(AVATAR_OUTFIT_COLORS, rand);
  const bottom = pick(AVATAR_PANTS_COLORS, rand);
  const shoes = pick(AVATAR_SHOE_COLORS, rand);

  return {
    gender,
    headId,
    topId,
    bottomId,
    shoesId,
    colors: { skin, hair, eye, top, bottom, shoes },
    skinColor: skin,
    hairColor: hair,
    outfitColor: top,
    pantsColor: bottom,
    shoeColor: shoes,
  };
}
