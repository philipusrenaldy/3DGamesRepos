import React, { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface SpeechBubble3DProps {
  text: string;
  kind?: 'icon' | 'text';
  position?: [number, number, number];
  distanceFactor?: number;
  zIndexRange?: [number, number];
}

/**
 * 3D floating speech bubble rendered smoothly above an avatar's head for quick emotes & quick chat.
 */
export const SpeechBubble3D: React.FC<SpeechBubble3DProps> = ({
  text,
  kind = 'text',
  position = [0, 1.92, 0],
  zIndexRange = [22, 0],
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const ageRef = useRef(0);

  useFrame((_state, delta) => {
    ageRef.current += Math.min(delta, 0.1);
    if (!groupRef.current) return;
    // Gentle upward float + elastic pop settle
    const bob = Math.sin(ageRef.current * 4.5) * 0.025;
    groupRef.current.position.y = position[1] + bob;
  });

  const isIcon = kind === 'icon';

  return (
    <group ref={groupRef} position={position}>
      <Html className="scene-3d-html" center zIndexRange={zIndexRange}>
        <div
          className="pointer-events-none select-none relative flex flex-col items-center"
          style={{
            animation: 'speechBubblePop 260ms cubic-bezier(0.22, 1.25, 0.36, 1) forwards',
          }}
        >
          <div
            className={`rounded-xl border shadow-lg backdrop-blur-md text-center ${
              isIcon
                ? 'bg-[#FFFDF8]/95 border-[#D4AF37]/80 leading-none'
                : 'font-bold tracking-wide text-[#1F1710] bg-[#FFFDF8]/95 border-[#D4AF37]/80 truncate'
            }`}
            style={{
              maxWidth: '140px',
              padding: isIcon ? '2px 8px' : '3px 8px',
              fontSize: isIcon ? 'clamp(15px, 4.5vh, 22px)' : 'clamp(10px, 2.8vh, 13px)',
              lineHeight: isIcon ? 1.1 : 1.2,
              boxShadow:
                '0 4px 12px rgba(24, 18, 12, 0.22), 0 0 0 1px rgba(212, 175, 55, 0.32)',
            }}
          >
            {text}
          </div>
          {/* Pointer tail */}
          <div className="w-2 h-2 -mt-1 rotate-45 bg-[#FFFDF8]/95 border-r border-b border-[#D4AF37]/80" />
        </div>
      </Html>
    </group>
  );
};
