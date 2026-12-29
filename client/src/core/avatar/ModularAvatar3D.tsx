import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  AvatarColors,
  AvatarConfig,
  AvatarGender,
  AvatarPartId,
  AvatarReactionType,
  DEFAULT_AVATAR_CONFIG,
  getAvatarModelUrl,
  sanitizeAvatarConfig,
} from '@3dgames/shared';

type PartSlot = 'head' | 'body' | 'legs' | 'feet';

interface TrackedMaterial {
  mat: THREE.MeshStandardMaterial;
  origName: string;
  slot: PartSlot;
  partId: AvatarPartId;
}

interface SeatedBindData {
  upperLegL?: THREE.Quaternion;
  upperLegR?: THREE.Quaternion;
  lowerLegL?: THREE.Quaternion;
  lowerLegR?: THREE.Quaternion;
  footL?: THREE.Quaternion;
  footR?: THREE.Quaternion;
  shinToFootL?: THREE.Vector3;
  shinToFootR?: THREE.Vector3;
}

interface AssembledAvatar {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  materials: TrackedMaterial[];
  bones: {
    root?: THREE.Bone;
    body?: THREE.Bone;
    hips?: THREE.Bone;
    upperLegL?: THREE.Bone;
    upperLegR?: THREE.Bone;
    lowerLegL?: THREE.Bone;
    lowerLegR?: THREE.Bone;
    footL?: THREE.Bone;
    footR?: THREE.Bone;
    upperArmL?: THREE.Bone;
    upperArmR?: THREE.Bone;
    lowerArmL?: THREE.Bone;
    lowerArmR?: THREE.Bone;
    neck?: THREE.Bone;
    head?: THREE.Bone;
  };
  bindData: SeatedBindData;
  restBodyY: number;
  headTopY: number;
}

// Quaternius models measure ~1.85m tall; scale by 0.80 (~1.48m) to match Resort chairs, tables & FPV eye height
export const QUATERNIUS_BASE_SCALE = 0.8;

const PART_SUFFIX_RE: Record<PartSlot, RegExp> = {
  head: /_Head$/i,
  body: /_Body$/i,
  legs: /_Legs$/i,
  feet: /_Feet$/i,
};

const ANY_PART_OR_WEAPON_RE = /(_Head|_Body|_Legs|_Feet|^Pistol)$/i;

// Pre-allocated scratch math objects (zero GC per frame)
const SCRATCH_X_AXIS = new THREE.Vector3(1, 0, 0);
const SCRATCH_Y_AXIS = new THREE.Vector3(0, 1, 0);

// Seated leg target rotations in character space (+Z forward, +Y up):
// Thigh swings forward ~83° (-1.45 rad) with slight natural ±5° outward knee spacing;
// Shin hangs vertically downward (+0.08 rad subtle tuck -> ~88° knee bend).
const SEAT_THIGH_L_ROT = new THREE.Quaternion()
  .setFromAxisAngle(SCRATCH_Y_AXIS, 0.09)
  .multiply(new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, -1.45));
const SEAT_THIGH_R_ROT = new THREE.Quaternion()
  .setFromAxisAngle(SCRATCH_Y_AXIS, -0.09)
  .multiply(new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, -1.45));
const SEAT_SHIN_L_ROT = new THREE.Quaternion()
  .setFromAxisAngle(SCRATCH_Y_AXIS, 0.09)
  .multiply(new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, 0.08));
const SEAT_SHIN_R_ROT = new THREE.Quaternion()
  .setFromAxisAngle(SCRATCH_Y_AXIS, -0.09)
  .multiply(new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, 0.08));
const SEAT_FOOT_L_ROT = new THREE.Quaternion().setFromAxisAngle(SCRATCH_Y_AXIS, 0.09);
const SEAT_FOOT_R_ROT = new THREE.Quaternion().setFromAxisAngle(SCRATCH_Y_AXIS, -0.09);

// Relaxed seated arms (upper arm slightly forward, forearm angled comfortably over thighs/table)
const SEAT_UPPER_ARM_DELTA = new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, -0.3);
const SEAT_LOWER_ARM_DELTA = new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, -0.58);

// Fallback relative rotations when bind-pose matrices are unavailable
const FALLBACK_ROT_FWD = new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, -1.45);
const FALLBACK_ROT_DOWN = new THREE.Quaternion().setFromAxisAngle(SCRATCH_X_AXIS, 1.45);

const SCRATCH_Q1 = new THREE.Quaternion();
const SCRATCH_Q2 = new THREE.Quaternion();
const SCRATCH_Q3 = new THREE.Quaternion();
const SCRATCH_V1 = new THREE.Vector3();
const SCRATCH_V2 = new THREE.Vector3();
const SCRATCH_COLOR = new THREE.Color();

function findBoneFlexible(
  bonesByName: Map<string, THREE.Bone>,
  exactNames: string[],
  regexPatterns: RegExp[]
): THREE.Bone | undefined {
  for (const exact of exactNames) {
    const b = bonesByName.get(exact);
    if (b) return b;
  }
  for (const re of regexPatterns) {
    for (const [name, bone] of bonesByName) {
      if (re.test(name)) return bone;
    }
  }
  return undefined;
}

/**
 * Computes a bone's parent orientation inside avatar-root local space (walking bone parents up to stopRoot)
 * so we can apply a clean model-space delta rotation to any arm/limb bone regardless of shoulder roll.
 */
function computeParentLocalQuat(
  bone: THREE.Bone,
  stopRoot: THREE.Object3D,
  out: THREE.Quaternion
): THREE.Quaternion {
  out.identity();
  const chain: THREE.Object3D[] = [];
  let cur = bone.parent;
  while (cur && cur !== stopRoot) {
    chain.push(cur);
    cur = cur.parent;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    out.multiply(chain[i].quaternion);
  }
  return out;
}

function applyModelSpaceDelta(
  bone: THREE.Bone,
  stopRoot: THREE.Object3D,
  deltaModelSpace: THREE.Quaternion
): void {
  computeParentLocalQuat(bone, stopRoot, SCRATCH_Q2);
  SCRATCH_Q3.copy(SCRATCH_Q2)
    .invert()
    .multiply(deltaModelSpace)
    .multiply(SCRATCH_Q2)
    .multiply(bone.quaternion);
  bone.quaternion.copy(SCRATCH_Q3);
}

function shadeColor(hex: string, factor: number, out: THREE.Color): THREE.Color {
  out.set(hex);
  out.multiplyScalar(factor);
  return out;
}

function applyModularColors(
  materials: TrackedMaterial[],
  colors: AvatarColors,
  gender: AvatarGender
): void {
  for (const entry of materials) {
    const { mat, origName, slot, partId } = entry;
    const name = origName;

    // 1. Skin (shared across head, body, legs, feet)
    if (name === 'Skin') {
      mat.color.set(colors.skin);
      continue;
    }
    if (name === 'Skin_Darker') {
      mat.color.copy(shadeColor(colors.skin, 0.85, SCRATCH_COLOR));
      continue;
    }

    // 2. Head slot: eyes, hair, eyebrows, headwear
    if (slot === 'head') {
      if (name === 'Eye' || (gender === 'female' && name === 'Brown')) {
        mat.color.set(colors.eye);
        continue;
      }
      if (
        name === 'Hair' ||
        name === 'Hair_White' ||
        name === 'Hair_Brown' ||
        name === 'Hair_Blond' ||
        name === 'Hair_Black' ||
        name === 'Eyebrows'
      ) {
        mat.color.set(colors.hair);
        continue;
      }
      if (gender === 'male' && partId === 'Punk' && (name === 'Red' || name === 'Red_Dark')) {
        mat.color.copy(
          name === 'Red_Dark'
            ? shadeColor(colors.hair, 0.78, SCRATCH_COLOR)
            : SCRATCH_COLOR.set(colors.hair)
        );
        continue;
      }
      if (gender === 'female' && partId === 'Formal' && name === 'Red') {
        mat.color.set(colors.hair);
        continue;
      }
      if (gender === 'female' && partId === 'Punk' && (name === 'Pink' || name === 'Black')) {
        mat.color.copy(
          name === 'Black'
            ? shadeColor(colors.hair, 0.65, SCRATCH_COLOR)
            : SCRATCH_COLOR.set(colors.hair)
        );
        continue;
      }
      if (gender === 'female' && partId === 'Witch' && name === 'Purple') {
        mat.color.set(colors.top);
        continue;
      }
      continue;
    }

    // 3. Body / Top slot
    if (slot === 'body') {
      if (name === 'Gold' || name === 'Metal' || name === 'Metal_Dark') {
        continue;
      }
      if (name === 'White') {
        // Female Casual shirt is named 'White'; male Suit/female Suit 'White' is dress shirt collar
        if (gender === 'female' && partId === 'Casual') {
          mat.color.set(colors.top);
        }
        continue;
      }
      if (name === 'Tie') {
        // Complementary rich darker accent for tie
        mat.color.copy(shadeColor(colors.top, 0.62, SCRATCH_COLOR));
        continue;
      }
      if (name === 'Green' || name === 'Brown2' || name === 'Beige') {
        // Secondary garment accent stays harmonious with chosen top color
        mat.color.copy(shadeColor(colors.top, 0.76, SCRATCH_COLOR));
        continue;
      }
      // Primary top garment material (Suit, Purple, LightBrown, Blue, Black, LightGreen, LimeGreen, Pink)
      mat.color.set(colors.top);
      continue;
    }

    // 4. Legs / Bottom slot
    if (slot === 'legs') {
      if (name === 'Gold' || name === 'Metal' || name === 'Metal_Dark') {
        continue;
      }
      if (name === 'White' && partId === 'Beach') {
        // Beach shorts stripe stays bright crisp white
        continue;
      }
      if (name === 'Brown_02' || name === 'Brown' || name === 'White') {
        mat.color.copy(shadeColor(colors.bottom, 0.82, SCRATCH_COLOR));
        continue;
      }
      mat.color.set(colors.bottom);
      continue;
    }

    // 5. Feet / Shoes slot
    if (slot === 'feet') {
      if (name === 'White') {
        // Keep sneaker sole crisp white
        continue;
      }
      if (name === 'Brown_02' || name === 'Grey') {
        mat.color.copy(shadeColor(colors.shoes, 0.88, SCRATCH_COLOR));
        continue;
      }
      mat.color.set(colors.shoes);
    }
  }
}

function findNodeMatching(root: THREE.Object3D, pattern: RegExp): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (!found && obj.name && pattern.test(obj.name)) {
      found = obj;
    }
  });
  return found;
}

export interface ModularAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated' | 'sit';
  isMoving?: boolean;
  scale?: number;
  bodyWidthScale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
  /** Preview or forced animation mode (used in Avatar Studio & cutscenes) */
  animationOverride?: 'idle' | 'walk' | 'wave' | 'celebrate' | 'shake' | 'interact' | null;
  /** Triggered one-shot reaction (from Quick Emote or Win/Fold/Bust) */
  reaction?: AvatarReactionType | null;
  reactionNonce?: number;
  /** Subtle head yaw offset in radians toward active player at the table */
  lookAtYaw?: number;
  /** Callback reporting computed local head top Y (after base scale & props.scale) */
  onHeadTopY?: (headTopY: number) => void;
}

export const ModularAvatar3D: React.FC<ModularAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  bodyWidthScale = 1,
  isTurn = false,
  castShadow = true,
  animationOverride = null,
  reaction = null,
  reactionNonce = 0,
  lookAtYaw = 0,
  onHeadTopY,
}) => {
  const isSeated = pose === 'seated' || pose === 'sit';

  const cfg = useMemo(
    () => (config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG),
    [config]
  );

  const headUrl = getAvatarModelUrl(cfg.gender, cfg.headId);
  const topUrl = getAvatarModelUrl(cfg.gender, cfg.topId);
  const bottomUrl = getAvatarModelUrl(cfg.gender, cfg.bottomId);
  const shoesUrl = getAvatarModelUrl(cfg.gender, cfg.shoesId);

  const headGltf = useGLTF(headUrl);
  const topGltf = useGLTF(topUrl);
  const bottomGltf = useGLTF(bottomUrl);
  const shoesGltf = useGLTF(shoesUrl);

  // Assemble 4 modular parts onto ONE single master Skeleton & AnimationMixer
  const assembled = useMemo<AssembledAvatar & { restHipsQuat: THREE.Quaternion }>(() => {
    const masterRoot = cloneSkinnedScene(topGltf.scene) as THREE.Group;

    // Collect all master skeleton bones by name
    const masterBonesByName = new Map<string, THREE.Bone>();
    let armatureNode: THREE.Object3D = masterRoot;
    masterRoot.traverse((obj) => {
      if (obj.name === 'CharacterArmature') {
        armatureNode = obj;
      }
      if ((obj as THREE.Bone).isBone) {
        masterBonesByName.set(obj.name, obj as THREE.Bone);
      }
    });

    // Remove existing mesh nodes (including Pistol) from masterRoot, keeping skeleton intact
    const toRemove: THREE.Object3D[] = [];
    masterRoot.traverse((obj) => {
      if (obj === masterRoot || obj === armatureNode || (obj as THREE.Bone).isBone) return;
      if (ANY_PART_OR_WEAPON_RE.test(obj.name)) {
        toRemove.push(obj);
      }
    });
    for (const node of toRemove) {
      node.parent?.remove(node);
    }

    const trackedMaterials: TrackedMaterial[] = [];
    const bindQuatByName = new Map<string, THREE.Quaternion>();
    const bindPosByName = new Map<string, THREE.Vector3>();
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    const extractAndBindPart = (
      sourceScene: THREE.Object3D,
      slot: PartSlot,
      partId: AvatarPartId
    ): THREE.Object3D | null => {
      const clonedSource = cloneSkinnedScene(sourceScene);
      const partNode = findNodeMatching(clonedSource, PART_SUFFIX_RE[slot]);
      if (!partNode) return null;

      partNode.parent?.remove(partNode);

      partNode.traverse((child) => {
        if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
          const skinned = child as THREE.SkinnedMesh;

          // Rebind SkinnedMesh to the single master Skeleton preserving bone order
          const origSkel = skinned.skeleton;
          if (origSkel) {
            const newBones: THREE.Bone[] = [];
            for (let i = 0; i < origSkel.bones.length; i++) {
              const origBone = origSkel.bones[i];
              const target = masterBonesByName.get(origBone.name);
              if (target) {
                newBones.push(target);
                // Record exact bind-pose world position & quaternion from inverseBindMatrix once
                if (!bindQuatByName.has(origBone.name) && origSkel.boneInverses[i]) {
                  tmpMat.copy(origSkel.boneInverses[i]).invert();
                  tmpMat.decompose(tmpPos, tmpQuat, tmpScale);
                  bindQuatByName.set(origBone.name, tmpQuat.clone());
                  bindPosByName.set(origBone.name, tmpPos.clone());
                }
              }
            }
            if (newBones.length === origSkel.bones.length) {
              const newInverses = origSkel.boneInverses.map((inv) => inv.clone());
              const sharedSkeleton = new THREE.Skeleton(newBones, newInverses);
              skinned.bind(sharedSkeleton, skinned.bindMatrix);
            }
          }

          // Clone material(s) per avatar instance so colors are 100% isolated across players & bots
          if (Array.isArray(skinned.material)) {
            skinned.material = skinned.material.map((m) => {
              const clonedMat = m.clone() as THREE.MeshStandardMaterial;
              clonedMat.roughness = Math.max(clonedMat.roughness ?? 0.65, 0.58);
              clonedMat.metalness = Math.min(clonedMat.metalness ?? 0.1, 0.25);
              trackedMaterials.push({
                mat: clonedMat,
                origName: m.name || clonedMat.name || '',
                slot,
                partId,
              });
              return clonedMat;
            });
          } else if (skinned.material) {
            const origMat = skinned.material;
            const clonedMat = origMat.clone() as THREE.MeshStandardMaterial;
            clonedMat.roughness = Math.max(clonedMat.roughness ?? 0.65, 0.58);
            clonedMat.metalness = Math.min(clonedMat.metalness ?? 0.1, 0.25);
            trackedMaterials.push({
              mat: clonedMat,
              origName: origMat.name || clonedMat.name || '',
              slot,
              partId,
            });
            skinned.material = clonedMat;
          }

          skinned.castShadow = castShadow;
          skinned.receiveShadow = true;
          skinned.frustumCulled = false;
        }
      });

      armatureNode.add(partNode);
      return partNode;
    };

    const headNode = extractAndBindPart(headGltf.scene, 'head', cfg.headId);
    extractAndBindPart(topGltf.scene, 'body', cfg.topId);
    extractAndBindPart(bottomGltf.scene, 'legs', cfg.bottomId);
    extractAndBindPart(shoesGltf.scene, 'feet', cfg.shoesId);

    // Measure actual head bounding box top for automatic hover name tag / speech bubble positioning
    masterRoot.updateMatrixWorld(true);
    let headTopY = 1.88;
    if (headNode) {
      const box = new THREE.Box3().setFromObject(headNode);
      if (Number.isFinite(box.max.y) && box.max.y > 0.5) {
        headTopY = box.max.y;
      }
    }

    // Create 1 single AnimationMixer driving the shared skeleton
    const mixer = new THREE.AnimationMixer(masterRoot);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of topGltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }

    // Flexible bone matching supporting Quaternius & alternative humanoid naming conventions
    const rootBone = findBoneFlexible(masterBonesByName, ['Root'], [/^root$/i]);
    const bodyBone = findBoneFlexible(masterBonesByName, ['Body'], [/^body$/i, /pelvis/i]);
    const hipsBone = findBoneFlexible(masterBonesByName, ['Hips'], [/^hips?$/i]);
    const upperLegL = findBoneFlexible(
      masterBonesByName,
      ['UpperLeg.L', 'UpperLeg_L', 'Thigh.L', 'LeftUpLeg'],
      [/(upperleg|thigh|upleg).*[._-]?l\b/i, /\bl[._-]?(upperleg|thigh|upleg)/i, /left.*(upperleg|thigh|upleg)/i]
    );
    const upperLegR = findBoneFlexible(
      masterBonesByName,
      ['UpperLeg.R', 'UpperLeg_R', 'Thigh.R', 'RightUpLeg'],
      [/(upperleg|thigh|upleg).*[._-]?r\b/i, /\br[._-]?(upperleg|thigh|upleg)/i, /right.*(upperleg|thigh|upleg)/i]
    );
    const lowerLegL = findBoneFlexible(
      masterBonesByName,
      ['LowerLeg.L', 'LowerLeg_L', 'Shin.L', 'Calf.L', 'LeftLeg'],
      [/(lowerleg|shin|calf).*[._-]?l\b/i, /\bl[._-]?(lowerleg|shin|calf)/i, /left.*(lowerleg|shin|calf)/i]
    );
    const lowerLegR = findBoneFlexible(
      masterBonesByName,
      ['LowerLeg.R', 'LowerLeg_R', 'Shin.R', 'Calf.R', 'RightLeg'],
      [/(lowerleg|shin|calf).*[._-]?r\b/i, /\br[._-]?(lowerleg|shin|calf)/i, /right.*(lowerleg|shin|calf)/i]
    );
    const footL = findBoneFlexible(
      masterBonesByName,
      ['Foot.L', 'Foot_L', 'LeftFoot'],
      [/foot.*[._-]?l\b/i, /\bl[._-]?foot/i, /left.*foot/i]
    );
    const footR = findBoneFlexible(
      masterBonesByName,
      ['Foot.R', 'Foot_R', 'RightFoot'],
      [/foot.*[._-]?r\b/i, /\br[._-]?foot/i, /right.*foot/i]
    );
    const upperArmL = findBoneFlexible(
      masterBonesByName,
      ['UpperArm.L', 'UpperArm_L', 'LeftArm'],
      [/upperarm.*[._-]?l\b/i, /\bl[._-]?upperarm/i, /left.*upperarm/i]
    );
    const upperArmR = findBoneFlexible(
      masterBonesByName,
      ['UpperArm.R', 'UpperArm_R', 'RightArm'],
      [/upperarm.*[._-]?r\b/i, /\br[._-]?upperarm/i, /right.*upperarm/i]
    );
    const lowerArmL = findBoneFlexible(
      masterBonesByName,
      ['LowerArm.L', 'LowerArm_L', 'ForeArm.L', 'LeftForeArm'],
      [/(lowerarm|forearm).*[._-]?l\b/i, /\bl[._-]?(lowerarm|forearm)/i, /left.*(lowerarm|forearm)/i]
    );
    const lowerArmR = findBoneFlexible(
      masterBonesByName,
      ['LowerArm.R', 'LowerArm_R', 'ForeArm.R', 'RightForeArm'],
      [/(lowerarm|forearm).*[._-]?r\b/i, /\br[._-]?(lowerarm|forearm)/i, /right.*(lowerarm|forearm)/i]
    );
    const neckBone = findBoneFlexible(masterBonesByName, ['Neck'], [/neck/i]);
    const headBone = findBoneFlexible(masterBonesByName, ['Head'], [/^head$/i]);

    const lowerLegLPos = lowerLegL ? bindPosByName.get(lowerLegL.name) : undefined;
    const footLPos = footL ? bindPosByName.get(footL.name) : undefined;
    const lowerLegRPos = lowerLegR ? bindPosByName.get(lowerLegR.name) : undefined;
    const footRPos = footR ? bindPosByName.get(footR.name) : undefined;

    const bindData: SeatedBindData = {
      upperLegL: upperLegL ? bindQuatByName.get(upperLegL.name) : undefined,
      upperLegR: upperLegR ? bindQuatByName.get(upperLegR.name) : undefined,
      lowerLegL: lowerLegL ? bindQuatByName.get(lowerLegL.name) : undefined,
      lowerLegR: lowerLegR ? bindQuatByName.get(lowerLegR.name) : undefined,
      footL: footL ? bindQuatByName.get(footL.name) : undefined,
      footR: footR ? bindQuatByName.get(footR.name) : undefined,
      shinToFootL:
        lowerLegLPos && footLPos ? footLPos.clone().sub(lowerLegLPos) : undefined,
      shinToFootR:
        lowerLegRPos && footRPos ? footRPos.clone().sub(lowerLegRPos) : undefined,
    };

    const restBodyY = bodyBone ? bodyBone.position.y : cfg.gender === 'female' ? 0.937 : 0.829;
    const restHipsQuat = hipsBone ? hipsBone.quaternion.clone() : new THREE.Quaternion();

    return {
      root: masterRoot,
      mixer,
      actions,
      materials: trackedMaterials,
      bones: {
        root: rootBone,
        body: bodyBone,
        hips: hipsBone,
        upperLegL,
        upperLegR,
        lowerLegL,
        lowerLegR,
        footL,
        footR,
        upperArmL,
        upperArmR,
        lowerArmL,
        lowerArmR,
        neck: neckBone,
        head: headBone,
      },
      bindData,
      restBodyY,
      restHipsQuat,
      headTopY,
    };
  }, [
    headGltf,
    topGltf,
    bottomGltf,
    shoesGltf,
    cfg.gender,
    cfg.headId,
    cfg.topId,
    cfg.bottomId,
    cfg.shoesId,
    castShadow,
  ]);

  // Dispose cloned materials & stop mixer when avatar assembly rebuilds or unmounts
  useEffect(() => {
    return () => {
      assembled.mixer.stopAllAction();
      assembled.mixer.uncacheRoot(assembled.root);
      for (const entry of assembled.materials) {
        entry.mat.dispose();
      }
    };
  }, [assembled]);

  // Apply real-time per-instance material colors without rebuilding meshes
  useEffect(() => {
    applyModularColors(assembled.materials, cfg.colors, cfg.gender);
  }, [
    assembled,
    cfg.gender,
    cfg.colors.skin,
    cfg.colors.hair,
    cfg.colors.eye,
    cfg.colors.top,
    cfg.colors.bottom,
    cfg.colors.shoes,
  ]);

  // Dynamic seat-contact Y offset matching both Male (~0.829) and Female (~0.937) pelvis heights
  const seatedOffsetY = isSeated ? -(assembled.restBodyY - 0.02) * QUATERNIUS_BASE_SCALE : 0;

  // Report automatic head bounding-box height (adjusting for seated drop)
  useEffect(() => {
    if (!onHeadTopY) return;
    const baseHeight = assembled.headTopY * QUATERNIUS_BASE_SCALE * scale;
    const effectiveY = baseHeight + seatedOffsetY * scale;
    onHeadTopY(effectiveY);
  }, [assembled.headTopY, seatedOffsetY, scale, onHeadTopY]);

  // Track active clip & reaction timer
  const currentClipRef = useRef<string | null>(null);
  const activeReactionRef = useRef<{ type: AvatarReactionType; until: number } | null>(null);
  const smoothedLookYawRef = useRef(0);

  useEffect(() => {
    if (!reaction || reactionNonce <= 0) return;
    const durationMs = reaction === 'celebrate' || reaction === 'wave' ? 2300 : 1500;
    activeReactionRef.current = {
      type: reaction,
      until: performance.now() + durationMs,
    };
  }, [reaction, reactionNonce]);

  const selectClipName = (): string => {
    if (animationOverride === 'walk') return 'Walk';
    if (animationOverride === 'wave' || animationOverride === 'celebrate') return 'Wave';
    if (animationOverride === 'shake') return 'HitRecieve';
    if (animationOverride === 'interact') return 'Interact';
    if (animationOverride === 'idle') return 'Idle';

    const now = performance.now();
    if (activeReactionRef.current && now < activeReactionRef.current.until) {
      const r = activeReactionRef.current.type;
      if (r === 'wave' || r === 'celebrate') return 'Wave';
      if (r === 'shake') return 'HitRecieve';
      if (r === 'interact') return 'Interact';
    }

    if (!isSeated && isMoving) return 'Walk';
    return 'Idle';
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);

    // 1. Switch animation clip with smooth crossfade
    const desiredName = selectClipName();
    const resolvedName =
      assembled.actions[desiredName]
        ? desiredName
        : assembled.actions.Idle
        ? 'Idle'
        : Object.keys(assembled.actions)[0];

    if (resolvedName && currentClipRef.current !== resolvedName) {
      const prev = currentClipRef.current ? assembled.actions[currentClipRef.current] : null;
      const next = assembled.actions[resolvedName];
      if (next) {
        next.reset();
        next.setEffectiveTimeScale(
          resolvedName === 'Walk' ? 1.15 : isSeated && resolvedName === 'Idle' ? 0.72 : 1.0
        );
        next.setEffectiveWeight(1);
        next.play();
        if (prev && prev !== next) {
          prev.crossFadeTo(next, 0.2, false);
        }
        currentClipRef.current = resolvedName;
      }
    } else if (resolvedName === 'Idle' && assembled.actions.Idle) {
      assembled.actions.Idle.setEffectiveTimeScale(isSeated ? 0.72 : 1.0);
    }

    // 2. Advance the single shared AnimationMixer
    assembled.mixer.update(dt);

    // 3. Post-mixer Procedural Sitting Bone Override (bend legs & place IK feet accurately)
    const {
      root: rootBone,
      body,
      hips,
      upperLegL,
      upperLegR,
      lowerLegL,
      lowerLegR,
      footL,
      footR,
      upperArmL,
      upperArmR,
      lowerArmL,
      lowerArmR,
      neck,
      head,
    } = assembled.bones;
    const { bindData } = assembled;

    if (isSeated) {
      // Neutralize Idle contrapposto hip yaw on Body so thighs point straight forward (+Z toward table),
      // while preserving upper-body forward alignment via non-accumulative Hips rotation.
      if (body) {
        SCRATCH_Q1.copy(body.quaternion);
        body.quaternion.identity();
        if (hips) {
          hips.quaternion.copy(SCRATCH_Q1).multiply(assembled.restHipsQuat);
        }
      }

      // Left leg: thigh forward ~83°, knee bent ~88°, IK foot tracked to shin ankle
      if (upperLegL) {
        if (bindData.upperLegL) {
          upperLegL.quaternion.copy(SEAT_THIGH_L_ROT).multiply(bindData.upperLegL);
        } else {
          upperLegL.quaternion.premultiply(FALLBACK_ROT_FWD);
        }

        if (lowerLegL) {
          if (bindData.lowerLegL) {
            SCRATCH_Q2.copy(upperLegL.quaternion)
              .invert()
              .multiply(SEAT_SHIN_L_ROT)
              .multiply(bindData.lowerLegL);
            lowerLegL.quaternion.copy(SCRATCH_Q2);
          } else {
            SCRATCH_Q2.copy(upperLegL.quaternion)
              .invert()
              .multiply(FALLBACK_ROT_DOWN)
              .multiply(upperLegL.quaternion)
              .multiply(lowerLegL.quaternion);
            lowerLegL.quaternion.copy(SCRATCH_Q2);
          }

          // Quaternius Foot.L is an IK sibling of Body under Root — move it right onto the ankle!
          if (footL && body && bindData.shinToFootL && footL.parent === body.parent) {
            SCRATCH_V1.copy(lowerLegL.position).applyQuaternion(upperLegL.quaternion);
            SCRATCH_V1.add(upperLegL.position).add(body.position); // Knee pos in Root space
            SCRATCH_V2.copy(bindData.shinToFootL).applyQuaternion(SEAT_SHIN_L_ROT);
            footL.position.copy(SCRATCH_V1).add(SCRATCH_V2);
            if (bindData.footL) {
              footL.quaternion.copy(SEAT_FOOT_L_ROT).multiply(bindData.footL);
            }
          }
        }
      }

      // Right leg: thigh forward ~83°, knee bent ~88°, IK foot tracked to shin ankle
      if (upperLegR) {
        if (bindData.upperLegR) {
          upperLegR.quaternion.copy(SEAT_THIGH_R_ROT).multiply(bindData.upperLegR);
        } else {
          upperLegR.quaternion.premultiply(FALLBACK_ROT_FWD);
        }

        if (lowerLegR) {
          if (bindData.lowerLegR) {
            SCRATCH_Q2.copy(upperLegR.quaternion)
              .invert()
              .multiply(SEAT_SHIN_R_ROT)
              .multiply(bindData.lowerLegR);
            lowerLegR.quaternion.copy(SCRATCH_Q2);
          } else {
            SCRATCH_Q2.copy(upperLegR.quaternion)
              .invert()
              .multiply(FALLBACK_ROT_DOWN)
              .multiply(upperLegR.quaternion)
              .multiply(lowerLegR.quaternion);
            lowerLegR.quaternion.copy(SCRATCH_Q2);
          }

          if (footR && body && bindData.shinToFootR && footR.parent === body.parent) {
            SCRATCH_V1.copy(lowerLegR.position).applyQuaternion(upperLegR.quaternion);
            SCRATCH_V1.add(upperLegR.position).add(body.position); // Knee pos in Root space
            SCRATCH_V2.copy(bindData.shinToFootR).applyQuaternion(SEAT_SHIN_R_ROT);
            footR.position.copy(SCRATCH_V1).add(SCRATCH_V2);
            if (bindData.footR) {
              footR.quaternion.copy(SEAT_FOOT_R_ROT).multiply(bindData.footR);
            }
          }
        }
      }

      // Relaxed seated arm posture over lap/table during Idle (skip during Wave/Interact/HitRecieve)
      if (currentClipRef.current === 'Idle') {
        const stopNode = rootBone ?? assembled.root;
        if (upperArmL) applyModelSpaceDelta(upperArmL, stopNode, SEAT_UPPER_ARM_DELTA);
        if (upperArmR) applyModelSpaceDelta(upperArmR, stopNode, SEAT_UPPER_ARM_DELTA);
        if (lowerArmL) applyModelSpaceDelta(lowerArmL, stopNode, SEAT_LOWER_ARM_DELTA);
        if (lowerArmR) applyModelSpaceDelta(lowerArmR, stopNode, SEAT_LOWER_ARM_DELTA);
      }
    } else if (hips) {
      // Restore rest Hips rotation cleanly when switching back to standing (e.g. in Avatar Studio)
      hips.quaternion.copy(assembled.restHipsQuat);
    }

    // 4. Subtle head turn toward active player + procedural head-shake on Fold/Bust reaction
    const clampedTargetYaw = THREE.MathUtils.clamp(lookAtYaw, -0.52, 0.52);
    const lerpRate = 1 - Math.exp(-dt * 8);
    smoothedLookYawRef.current = THREE.MathUtils.lerp(
      smoothedLookYawRef.current,
      clampedTargetYaw,
      lerpRate
    );

    const isShaking =
      animationOverride === 'shake' ||
      (activeReactionRef.current?.type === 'shake' &&
        performance.now() < activeReactionRef.current.until);
    const shakeYaw = isShaking ? Math.sin(state.clock.elapsedTime * 22) * 0.32 : 0;
    const totalYaw = smoothedLookYawRef.current + shakeYaw;

    if (Math.abs(totalYaw) > 0.004) {
      if (neck) {
        SCRATCH_Q1.setFromAxisAngle(SCRATCH_Y_AXIS, totalYaw * 0.42);
        neck.quaternion.premultiply(SCRATCH_Q1);
      }
      if (head) {
        SCRATCH_Q1.setFromAxisAngle(SCRATCH_Y_AXIS, totalYaw * 0.58);
        head.quaternion.premultiply(SCRATCH_Q1);
      }
    }
  });

  const s = QUATERNIUS_BASE_SCALE * scale;

  return (
    <group>
      {/* Subtle warm ground ring only for standing active indicator (seated tables use TableJuiceEffects) */}
      {isTurn && !isSeated && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.34 * scale, 0.44 * scale, 24]} />
          <meshBasicMaterial
            color="#FACC15"
            transparent
            opacity={0.7}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      <group
        position={[0, seatedOffsetY * scale, 0]}
        scale={[s * bodyWidthScale, s, s]}
      >
        <primitive object={assembled.root} />
      </group>
    </group>
  );
};

// Preload core male & female Suit models so lobby NPCs and default avatar render immediately
useGLTF.preload('/models/avatars/modular-men/Suit.gltf');
useGLTF.preload('/models/avatars/modular-women/Suit.gltf');
