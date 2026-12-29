import React, { Component, Suspense, useCallback, useMemo, useState } from 'react';
import {
  AvatarConfig,
  AvatarReactionType,
  DEFAULT_AVATAR_CONFIG,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import { ModularAvatar3D, QUATERNIUS_BASE_SCALE } from './ModularAvatar3D';

/**
 * NPC presets using Quaternius Suit.gltf:
 * - BODYGUARD_NPC_AVATAR: dark charcoal/black tailored suit for 2 VIP Casino Security guards
 * - CASHIER_NPC_AVATAR: neat emerald & charcoal resort blazer/suit for Grand Atrium Cashier
 * - DEALER_NPC_AVATAR: crisp crimson-vest suit for Blackjack / Casino Dealer
 */
export const BODYGUARD_NPC_AVATAR: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#E8B48A',
    hair: '#171514',
    eye: '#141418',
    top: '#171A22',
    bottom: '#12151C',
    shoes: '#0E1014',
  },
  skinColor: '#E8B48A',
  hairColor: '#171514',
  outfitColor: '#171A22',
  pantsColor: '#12151C',
  shoeColor: '#0E1014',
};

export const CASHIER_NPC_AVATAR: AvatarConfig = {
  gender: 'female',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#F5CFAF',
    hair: '#3E281C',
    eye: '#261A14',
    top: '#1B5E46',
    bottom: '#1F2735',
    shoes: '#1D1917',
  },
  skinColor: '#F5CFAF',
  hairColor: '#3E281C',
  outfitColor: '#1B5E46',
  pantsColor: '#1F2735',
  shoeColor: '#1D1917',
};

export const DEALER_NPC_AVATAR: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#F5CFAF',
    hair: '#1F1B18',
    eye: '#201916',
    top: '#8F2229',
    bottom: '#191D26',
    shoes: '#14161B',
  },
  skinColor: '#F5CFAF',
  hairColor: '#1F1B18',
  outfitColor: '#8F2229',
  pantsColor: '#191D26',
  shoeColor: '#14161B',
};

/**
 * Lightweight silhouette shown for a split-second only while a Quaternius .gltf file streams in.
 */
const AvatarLoadingPlaceholder: React.FC<{
  config: AvatarConfig;
  pose: 'standing' | 'seated' | 'sit';
  scale: number;
}> = ({ config, pose, scale }) => {
  const isSeated = pose === 'seated' || pose === 'sit';
  const yOffset = isSeated ? -0.35 : 0;
  return (
    <group position={[0, yOffset * scale, 0]} scale={scale}>
      <mesh position={[0, 0.72, 0]}>
        <capsuleGeometry args={[0.19, 0.42, 6, 10]} />
        <meshStandardMaterial color={config.colors.top} roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.24, 0]}>
        <sphereGeometry args={[0.17, 10, 10]} />
        <meshStandardMaterial color={config.colors.skin} roughness={0.72} />
      </mesh>
    </group>
  );
};

interface AvatarErrorBoundaryState {
  hasError: boolean;
}

class AvatarErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  AvatarErrorBoundaryState
> {
  state: AvatarErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AvatarErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Estimate head top Y immediately (before/during GLTF bounding box measurement) so name tags never jump.
 */
export function estimateAvatarHeadTopY(
  config: AvatarConfig | null | undefined,
  pose: 'standing' | 'seated' | 'sit' = 'standing',
  scale = 1
): number {
  const cfg = config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG;
  let rawMaxY = 1.86;
  if (cfg.gender === 'female' && cfg.headId === 'Witch') rawMaxY = 2.05;
  else if (cfg.gender === 'male' && cfg.headId === 'King') rawMaxY = 1.92;
  else if (cfg.headId === 'Punk') rawMaxY = 1.92;
  const baseH = rawMaxY * QUATERNIUS_BASE_SCALE * scale;
  const isSeated = pose === 'seated' || pose === 'sit';
  const restBodyY = cfg.gender === 'female' ? 0.937 : 0.829;
  const seatedOffsetY = -(restBodyY - 0.02) * QUATERNIUS_BASE_SCALE;
  return isSeated ? baseH + seatedOffsetY * scale : baseH;
}

export interface ToonAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated' | 'sit';
  isMoving?: boolean;
  scale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
  /** Optional shoulder/width scale (e.g., 1.22 for broad-shouldered Security Bodyguards) */
  bodyWidthScale?: number;
  /** Preview / cutscene animation override */
  animationOverride?: 'idle' | 'walk' | 'wave' | 'celebrate' | 'shake' | 'interact' | null;
  /** One-shot reaction clip triggered by emotes or game moments (Win/Fold/Bust) */
  reaction?: AvatarReactionType | null;
  reactionNonce?: number;
  /** Subtle head turn yaw (radians) toward active player at the table */
  lookAtYaw?: number;
  /** Optional callback receiving the exact measured head bounding box top Y */
  onHeadTopY?: (headTopY: number) => void;
  /** Optional render prop placed automatically right above the head bounding box */
  renderHeadOverlay?: (headTopY: number) => React.ReactNode;
  /** Legacy prop preserved for API compatibility */
  glbUrl?: string;
}

/**
 * Primary 3D Avatar component backed by Quaternius Modular Mix-and-Match glTF (Male & Female)
 * sharing 1 single Skeleton + AnimationMixer with per-instance cloned materials.
 */
export const ToonAvatar3D: React.FC<ToonAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  isTurn = false,
  castShadow = true,
  bodyWidthScale = 1,
  animationOverride = null,
  reaction = null,
  reactionNonce = 0,
  lookAtYaw = 0,
  onHeadTopY,
  renderHeadOverlay,
}) => {
  const cfg = useMemo(
    () => (config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG),
    [config]
  );

  const [measuredHeadTopY, setMeasuredHeadTopY] = useState<number>(() =>
    estimateAvatarHeadTopY(cfg, pose, scale)
  );

  const handleHeadTopY = useCallback(
    (y: number) => {
      setMeasuredHeadTopY(y);
      onHeadTopY?.(y);
    },
    [onHeadTopY]
  );

  const fallback = (
    <AvatarLoadingPlaceholder config={cfg} pose={pose} scale={scale} />
  );

  return (
    <group>
      <AvatarErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <ModularAvatar3D
            config={cfg}
            pose={pose}
            isMoving={isMoving}
            scale={scale}
            bodyWidthScale={bodyWidthScale}
            isTurn={isTurn}
            castShadow={castShadow}
            animationOverride={animationOverride}
            reaction={reaction}
            reactionNonce={reactionNonce}
            lookAtYaw={lookAtYaw}
            onHeadTopY={handleHeadTopY}
          />
        </Suspense>
      </AvatarErrorBoundary>
      {renderHeadOverlay ? renderHeadOverlay(measuredHeadTopY) : null}
    </group>
  );
};

export const KenneyAvatar3D = ToonAvatar3D;
