import React, { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  AvatarColors,
  AvatarConfig,
  AvatarReactionType,
  BLENDER_CHARACTER_GLB_URL,
  DEFAULT_AVATAR_CONFIG,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import { DRACO_DECODER_PATH } from '../assets/blenderAssets';

// Pixar Blender character is already built to exact 1.65 m standing height!
// Scale slightly by 0.96 so eye height & chair fit match tables harmoniously.
export const QUATERNIUS_BASE_SCALE = 0.96;

interface TrackedBlenderMaterial {
  mat: THREE.MeshStandardMaterial;
  origName: string;
}

interface AssembledPixarAvatar {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  materials: TrackedBlenderMaterial[];
  modularNodes: Map<string, THREE.Object3D>;
  headBone?: THREE.Bone;
}

const ALL_MODULAR_PREFIXES = ['Head_', 'Hair_', 'Top_', 'Bottom_', 'Shoes_', 'Acc_'];
const SCRATCH_COLOR = new THREE.Color();

function isModularMeshName(name: string): boolean {
  return ALL_MODULAR_PREFIXES.some((p) => name.startsWith(p));
}

function getBaseMaterialKey(rawName: string): string {
  // Strip Blender numeric suffixes like ".001"
  return rawName.replace(/\.\d+$/, '');
}

function applyPixarColors(
  materials: TrackedBlenderMaterial[],
  colors: AvatarColors
): void {
  const topInnerHex = colors.topInner || '#F5F2EB';
  const accessoryHex = colors.accessory || '#1B1D24';

  for (const { mat, origName } of materials) {
    const key = getBaseMaterialKey(origName);
    switch (key) {
      case 'Mat_Skin':
        mat.color.set(colors.skin);
        break;
      case 'Mat_SkinBlush':
        SCRATCH_COLOR.set(colors.skin).lerp(new THREE.Color('#E86868'), 0.34);
        mat.color.copy(SCRATCH_COLOR);
        break;
      case 'Mat_Hair':
        mat.color.set(colors.hair);
        break;
      case 'Mat_EyeIris':
        mat.color.set(colors.eye);
        break;
      case 'Mat_TopMain':
        mat.color.set(colors.top);
        break;
      case 'Mat_TopInner':
        mat.color.set(topInnerHex);
        break;
      case 'Mat_Bottom':
        mat.color.set(colors.bottom);
        break;
      case 'Mat_Shoes':
        mat.color.set(colors.shoes);
        break;
      case 'Mat_Accessory':
        mat.color.set(accessoryHex);
        break;
      default:
        break;
    }
  }
}

export interface ModularAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated' | 'sit';
  isMoving?: boolean;
  scale?: number;
  bodyWidthScale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
  animationOverride?: 'idle' | 'walk' | 'sit' | 'wave' | 'celebrate' | 'shake' | 'interact' | null;
  reaction?: AvatarReactionType | null;
  reactionNonce?: number;
  lookAtYaw?: number;
  onHeadTopY?: (headTopY: number) => void;
}

export const ModularAvatar3D: React.FC<ModularAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  bodyWidthScale = 1,
  castShadow = true,
  animationOverride = null,
  reaction = null,
  reactionNonce = 0,
  lookAtYaw = 0,
  onHeadTopY,
}) => {
  const isSeated = pose === 'seated' || pose === 'sit' || animationOverride === 'sit';

  const cfg = useMemo(
    () => (config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG),
    [config]
  );

  const gltf = useGLTF(BLENDER_CHARACTER_GLB_URL, DRACO_DECODER_PATH);

  // Clone the rigged Pixar Blender scene once per avatar instance using SkeletonUtils.clone
  const assembled = useMemo<AssembledPixarAvatar>(() => {
    const root = cloneSkinnedScene(gltf.scene) as THREE.Group;
    const materials: TrackedBlenderMaterial[] = [];
    const modularNodes = new Map<string, THREE.Object3D>();
    let headBone: THREE.Bone | undefined;

    const isDescendantOfModular = (obj: THREE.Object3D): boolean => {
      let parent = obj.parent;
      while (parent && parent !== root) {
        if (parent.name && isModularMeshName(parent.name)) {
          return true;
        }
        parent = parent.parent;
      }
      return false;
    };

    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && obj.name === 'Head') {
        headBone = obj as THREE.Bone;
      }

      // Only register top-level modular nodes (Groups or standalone meshes) so multi-primitive
      // child SkinnedMeshes (e.g. Head_Male_Base_Mesh, Top_Blazer_Mesh_1) stay visible = true
      // and inherit visibility from their parent modular node.
      if (obj.name && isModularMeshName(obj.name) && !isDescendantOfModular(obj)) {
        modularNodes.set(obj.name, obj);
      }

      if ((obj as THREE.Mesh).isMesh || (obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const cloned = m.clone() as THREE.MeshStandardMaterial;
            materials.push({ mat: cloned, origName: m.name || cloned.name || '' });
            return cloned;
          });
        } else if (mesh.material) {
          const orig = mesh.material;
          const cloned = orig.clone() as THREE.MeshStandardMaterial;
          materials.push({ mat: cloned, origName: orig.name || cloned.name || '' });
          mesh.material = cloned;
        }
      }
    });

    const mixer = new THREE.AnimationMixer(root);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of gltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }

    return {
      root,
      mixer,
      actions,
      materials,
      modularNodes,
      headBone,
    };
  }, [gltf.scene, gltf.animations, castShadow]);

  // Clean up cloned materials & mixer on unmount
  useEffect(() => {
    return () => {
      assembled.mixer.stopAllAction();
      assembled.mixer.uncacheRoot(assembled.root);
      for (const entry of assembled.materials) {
        entry.mat.dispose();
      }
    };
  }, [assembled]);

  // Toggle active modular meshes on the single unified Armature
  useEffect(() => {
    const activeSet = new Set<string>([
      cfg.gender === 'female' ? 'Head_Female' : 'Head_Male',
      cfg.hairId || 'Hair_SidePart',
      cfg.blenderTopId || 'Top_Blazer',
      cfg.blenderBottomId || 'Bottom_SlimPants',
      cfg.blenderShoesId || 'Shoes_Sneakers',
    ]);
    if (cfg.accessoryId && cfg.accessoryId !== 'none') {
      activeSet.add(cfg.accessoryId);
    }

    for (const [name, node] of assembled.modularNodes) {
      // Handle both object name and potential "_1" suffix when multi-material split creates child meshes
      const base = name.replace(/_\d+$/, '');
      node.visible = activeSet.has(name) || activeSet.has(base);
    }
  }, [
    assembled,
    cfg.gender,
    cfg.hairId,
    cfg.blenderTopId,
    cfg.blenderBottomId,
    cfg.blenderShoesId,
    cfg.accessoryId,
  ]);

  // Apply real-time material colors without rebuilding meshes
  useEffect(() => {
    applyPixarColors(assembled.materials, cfg.colors);
  }, [
    assembled,
    cfg.colors.skin,
    cfg.colors.hair,
    cfg.colors.eye,
    cfg.colors.top,
    cfg.colors.topInner,
    cfg.colors.bottom,
    cfg.colors.shoes,
    cfg.colors.accessory,
  ]);

  // Native Sit animation lowers hips onto a 0.48m chair when placed at floor Y=0.
  // Because table seat groups place seated avatars at chair seat Y=0.49, offset down by -0.49 so feet touch floor!
  const seatedOffsetY = isSeated ? -0.49 : 0;

  // Report head top Y for FloatingNameTag & SpeechBubble3D
  useEffect(() => {
    if (!onHeadTopY) return;
    const standingTop = (cfg.accessoryId === 'Acc_Crown' || cfg.accessoryId === 'Acc_Fedora' ? 1.72 : 1.65) * QUATERNIUS_BASE_SCALE * scale;
    const effectiveY = isSeated ? standingTop - 0.22 * QUATERNIUS_BASE_SCALE * scale + seatedOffsetY * scale : standingTop;
    onHeadTopY(effectiveY);
  }, [cfg.accessoryId, isSeated, seatedOffsetY, scale, onHeadTopY]);

  const currentClipRef = useRef<string | null>(null);
  const activeReactionRef = useRef<{ type: AvatarReactionType; until: number } | null>(null);
  const smoothedLookYawRef = useRef(0);

  // Reset active clip ref whenever assembled mixer is recreated so it starts immediately (no T-pose freeze)
  useEffect(() => {
    currentClipRef.current = null;
  }, [assembled]);

  useEffect(() => {
    if (!reaction || reactionNonce <= 0) return;
    const durationMs = reaction === 'celebrate' || reaction === 'wave' ? 2400 : 1500;
    activeReactionRef.current = {
      type: reaction,
      until: performance.now() + durationMs,
    };
  }, [reaction, reactionNonce]);

  const selectClipName = (): string => {
    // Seated avatars must stay on the 'Sit' clip so legs never straighten & clip through the chair
    if (isSeated) return 'Sit';

    if (animationOverride === 'walk') return 'Walk';
    if (animationOverride === 'wave') return 'Wave';
    if (animationOverride === 'celebrate') return 'Celebrate';
    if (animationOverride === 'idle') return 'Idle';

    const now = performance.now();
    if (activeReactionRef.current && now < activeReactionRef.current.until) {
      const r = activeReactionRef.current.type;
      if (r === 'celebrate') return 'Celebrate';
      if (r === 'wave') return 'Wave';
    }

    if (isMoving) return 'Walk';
    return 'Idle';
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    const desiredName = selectClipName();
    const resolvedName = assembled.actions[desiredName]
      ? desiredName
      : assembled.actions.Idle
      ? 'Idle'
      : Object.keys(assembled.actions)[0];

    if (resolvedName && currentClipRef.current !== resolvedName) {
      const prev = currentClipRef.current ? assembled.actions[currentClipRef.current] : null;
      const next = assembled.actions[resolvedName];
      if (next) {
        next.reset();
        next.setEffectiveTimeScale(resolvedName === 'Walk' ? 1.25 : 1.0);
        next.setEffectiveWeight(1);
        next.play();
        if (prev && prev !== next) {
          prev.crossFadeTo(next, 0.18, false);
        }
        currentClipRef.current = resolvedName;
      }
    }

    assembled.mixer.update(dt);

    if (assembled.headBone) {
      // Smooth lookAt head turn toward active table speaker (and smoothly return to 0)
      const targetYaw = THREE.MathUtils.clamp(lookAtYaw, -0.55, 0.55);
      smoothedLookYawRef.current = THREE.MathUtils.lerp(
        smoothedLookYawRef.current,
        targetYaw,
        1 - Math.exp(-8 * dt)
      );
      if (Math.abs(smoothedLookYawRef.current) > 0.001) {
        assembled.headBone.rotation.y += smoothedLookYawRef.current;
      }

      // Expressive seated head reaction without standing up / clipping through chair
      if (isSeated && activeReactionRef.current) {
        const now = performance.now();
        if (now < activeReactionRef.current.until) {
          const t = state.clock.elapsedTime;
          const r = activeReactionRef.current.type;
          if (r === 'celebrate') {
            assembled.headBone.rotation.x += Math.sin(t * 14) * 0.14;
            assembled.headBone.rotation.z += Math.sin(t * 7) * 0.08;
          } else if (r === 'wave') {
            assembled.headBone.rotation.x += Math.sin(t * 10) * 0.12;
            assembled.headBone.rotation.z += Math.sin(t * 5) * 0.05;
          } else if (r === 'shake') {
            assembled.headBone.rotation.y += Math.sin(t * 16) * 0.22;
          } else if (r === 'interact') {
            assembled.headBone.rotation.x += Math.sin(t * 8) * 0.09;
          }
        }
      }
    }
  });

  const finalScaleY = QUATERNIUS_BASE_SCALE * scale;
  const finalScaleX = finalScaleY * bodyWidthScale;

  return (
    <group
      position={[0, seatedOffsetY * scale, 0]}
      scale={[finalScaleX, finalScaleY, finalScaleY]}
    >
      <primitive object={assembled.root} />
    </group>
  );
};
