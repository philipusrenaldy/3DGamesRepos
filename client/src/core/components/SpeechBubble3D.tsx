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
  distanceFactor = 8.6,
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
      <Html
        className="scene-3d-html"
        center
        distanceFactor={distanceFactor}
        zIndexRange={zIndexRange}
      >
        <div
          className="pointer-events-none select-none relative flex flex-col items-center"
          style={{
            animation: 'speechBubblePop 260ms cubic-bezier(0.22, 1.25, 0.36, 1) forwards',
          }}
        >
          <div
            className={`whitespace-nowrap rounded-2xl border shadow-xl backdrop-blur-md ${
              isIcon
                ? 'px-3 py-1 text-2xl leading-none bg-[#FFFDF8]/95 border-[#D4AF37]/80'
                : 'px-3.5 py-1.5 text-[13px] font-bold tracking-wide text-[#1F1710] bg-[#FFFDF8]/95 border-[#D4AF37]/80'
            }`}
            style={{
              boxShadow:
                '0 8px 20px rgba(24, 18, 12, 0.25), 0 0 0 1px rgba(212, 175, 55, 0.35)',
            }}
          >
            {text}
          </div>
          {/* Pointer tail */}
          <div
            className="w-2.5 h-2.5 -mt-1.5 rotate-45 bg-[#FFFDF8]/95 border-r border-b border-[#D4AF37]/80"
          />
        </div>
      </Html>
    </group>
  );
};
