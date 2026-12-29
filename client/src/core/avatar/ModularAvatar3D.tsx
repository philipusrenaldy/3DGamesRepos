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

interface AssembledAvatar {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  materials: TrackedMaterial[];
  bones: {
    body?: THREE.Bone;
    hips?: THREE.Bone;
    upperLegL?: THREE.Bone;
    upperLegR?: THREE.Bone;
    lowerLegL?: THREE.Bone;
    lowerLegR?: THREE.Bone;
    upperArmL?: THREE.Bone;
    upperArmR?: THREE.Bone;
    neck?: THREE.Bone;
    head?: THREE.Bone;
  };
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
const SCRATCH_ROT_FWD = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  -1.42
);
const SCRATCH_ROT_DOWN = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  1.42
);
const SCRATCH_ARM_FWD = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  -0.36
);
const SCRATCH_Y_AXIS = new THREE.Vector3(0, 1, 0);
const SCRATCH_Q1 = new THREE.Quaternion();
const SCRATCH_Q2 = new THREE.Quaternion();
const SCRATCH_COLOR = new THREE.Color();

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
  pose?: 'standing' | 'seated';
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
  const assembled = useMemo<AssembledAvatar>(() => {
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
            for (const origBone of origSkel.bones) {
              const target = masterBonesByName.get(origBone.name);
              if (target) {
                newBones.push(target);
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

    const bodyBone = masterBonesByName.get('Body');
    const restBodyY = bodyBone ? bodyBone.position.y : 0.829;

    return {
      root: masterRoot,
      mixer,
      actions,
      materials: trackedMaterials,
      bones: {
        body: bodyBone,
        hips: masterBonesByName.get('Hips'),
        upperLegL: masterBonesByName.get('UpperLeg.L'),
        upperLegR: masterBonesByName.get('UpperLeg.R'),
        lowerLegL: masterBonesByName.get('LowerLeg.L'),
        lowerLegR: masterBonesByName.get('LowerLeg.R'),
        upperArmL: masterBonesByName.get('UpperArm.L'),
        upperArmR: masterBonesByName.get('UpperArm.R'),
        neck: masterBonesByName.get('Neck'),
        head: masterBonesByName.get('Head'),
      },
      restBodyY,
      headTopY,
    };
  }, [
    headGltf,
    topGltf,
    bottomGltf,
    shoesGltf,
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

  // Report automatic head bounding-box height (adjusting for seated drop)
  useEffect(() => {
    if (!onHeadTopY) return;
    const baseHeight = assembled.headTopY * QUATERNIUS_BASE_SCALE * scale;
    const effectiveY = pose === 'seated' ? baseHeight - 0.56 * scale : baseHeight;
    onHeadTopY(effectiveY);
  }, [assembled.headTopY, scale, pose, onHeadTopY]);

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

    if (pose === 'standing' && isMoving) return 'Walk';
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
        next.setEffectiveTimeScale(resolvedName === 'Walk' ? 1.15 : 1.0);
        next.setEffectiveWeight(1);
        next.play();
        if (prev && prev !== next) {
          prev.crossFadeTo(next, 0.2, false);
        }
        currentClipRef.current = resolvedName;
      }
    }

    // 2. Advance the single shared AnimationMixer
    assembled.mixer.update(dt);

    // 3. Post-mixer procedural seated pose (legs bent neatly on chair while upper body animates!)
    const {
      upperLegL,
      upperLegR,
      lowerLegL,
      lowerLegR,
      upperArmL,
      upperArmR,
      neck,
      head,
    } = assembled.bones;

    if (pose === 'seated') {
      if (upperLegL) {
        SCRATCH_Q1.copy(SCRATCH_ROT_FWD).multiply(upperLegL.quaternion);
        upperLegL.quaternion.copy(SCRATCH_Q1);
        if (lowerLegL) {
          SCRATCH_Q2.copy(upperLegL.quaternion)
            .invert()
            .multiply(SCRATCH_ROT_DOWN)
            .multiply(upperLegL.quaternion)
            .multiply(lowerLegL.quaternion);
          lowerLegL.quaternion.copy(SCRATCH_Q2);
        }
      }
      if (upperLegR) {
        SCRATCH_Q1.copy(SCRATCH_ROT_FWD).multiply(upperLegR.quaternion);
        upperLegR.quaternion.copy(SCRATCH_Q1);
        if (lowerLegR) {
          SCRATCH_Q2.copy(upperLegR.quaternion)
            .invert()
            .multiply(SCRATCH_ROT_DOWN)
            .multiply(upperLegR.quaternion)
            .multiply(lowerLegR.quaternion);
          lowerLegR.quaternion.copy(SCRATCH_Q2);
        }
      }
      // Slight relaxed arm forward posture when idle seated (skip during Wave/Interact)
      if (currentClipRef.current === 'Idle') {
        if (upperArmL) upperArmL.quaternion.premultiply(SCRATCH_ARM_FWD);
        if (upperArmR) upperArmR.quaternion.premultiply(SCRATCH_ARM_FWD);
      }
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

  const seatedOffsetY = pose === 'seated' ? -0.56 : 0;
  const s = QUATERNIUS_BASE_SCALE * scale;

  return (
    <group>
      {/* Golden subtle ground ring when it is this player's turn */}
      {isTurn && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, pose === 'seated' ? -0.46 : 0.015, 0]}>
          <ringGeometry args={[0.34 * scale, 0.44 * scale, 24]} />
          <meshBasicMaterial
            color="#FACC15"
            transparent
            opacity={0.75}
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
