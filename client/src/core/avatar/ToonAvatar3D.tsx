import React, { Component, Suspense, useCallback, useMemo, useState } from 'react';
import {
  AvatarConfig,
  AvatarReactionType,
  DEFAULT_AVATAR_CONFIG,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import { ModularAvatar3D, QUATERNIUS_BASE_SCALE } from './ModularAvatar3D';

/**
 * NPC presets built on the Pixar-style Blender modular character:
 * - BODYGUARD_NPC_AVATAR: dark black tuxedo + glossy sunglasses for 2 VIP Casino Security guards
 * - CASHIER_NPC_AVATAR: female emerald resort blazer + bob hair for Grand Atrium Cashier
 * - DEALER_NPC_AVATAR: crisp crimson casino vest for Blackjack Dealer
 */
export const BODYGUARD_NPC_AVATAR: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  hairId: 'Hair_Short',
  blenderTopId: 'Top_Tuxedo',
  blenderBottomId: 'Bottom_SlimPants',
  blenderShoesId: 'Shoes_Loafers',
  accessoryId: 'Acc_Sunglasses',
  colors: {
    skin: '#E8B48A',
    hair: '#171514',
    eye: '#141418',
    top: '#14171F',
    topInner: '#F5F2EB',
    bottom: '#101319',
    shoes: '#0E1014',
    accessory: '#111318',
  },
  skinColor: '#E8B48A',
  hairColor: '#171514',
  outfitColor: '#14171F',
  pantsColor: '#101319',
  shoeColor: '#0E1014',
};

export const CASHIER_NPC_AVATAR: AvatarConfig = {
  gender: 'female',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  hairId: 'Hair_Bob',
  blenderTopId: 'Top_Blazer',
  blenderBottomId: 'Bottom_Skirt',
  blenderShoesId: 'Shoes_Loafers',
  accessoryId: 'none',
  colors: {
    skin: '#F5CFAF',
    hair: '#3E281C',
    eye: '#261A14',
    top: '#1B5E46',
    topInner: '#FFFBF2',
    bottom: '#1F2735',
    shoes: '#1D1917',
    accessory: '#B8860B',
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
  hairId: 'Hair_SidePart',
  blenderTopId: 'Top_CasinoVest',
  blenderBottomId: 'Bottom_SlimPants',
  blenderShoesId: 'Shoes_Loafers',
  accessoryId: 'none',
  colors: {
    skin: '#F5CFAF',
    hair: '#1F1B18',
    eye: '#201916',
    top: '#8F2229',
    topInner: '#F8F5EE',
    bottom: '#191D26',
    shoes: '#14161B',
    accessory: '#B8860B',
  },
  skinColor: '#F5CFAF',
  hairColor: '#1F1B18',
  outfitColor: '#8F2229',
  pantsColor: '#191D26',
  shoeColor: '#14161B',
};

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

export function estimateAvatarHeadTopY(
  config: AvatarConfig | null | undefined,
  pose: 'standing' | 'seated' | 'sit' = 'standing',
  scale = 1
): number {
  const cfg = config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG;
  const rawMaxY =
    cfg.accessoryId === 'Acc_Crown' || cfg.accessoryId === 'Acc_Fedora' ? 1.72 : 1.65;
  const baseH = rawMaxY * QUATERNIUS_BASE_SCALE * scale;
  const isSeated = pose === 'seated' || pose === 'sit';
  return isSeated ? baseH - (0.22 * QUATERNIUS_BASE_SCALE + 0.49) * scale : baseH;
}

export interface ToonAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated' | 'sit';
  isMoving?: boolean;
  scale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
  bodyWidthScale?: number;
  animationOverride?: 'idle' | 'walk' | 'sit' | 'wave' | 'celebrate' | 'shake' | 'interact' | null;
  reaction?: AvatarReactionType | null;
  reactionNonce?: number;
  lookAtYaw?: number;
  onHeadTopY?: (headTopY: number) => void;
  renderHeadOverlay?: (headTopY: number) => React.ReactNode;
  glbUrl?: string;
}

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
