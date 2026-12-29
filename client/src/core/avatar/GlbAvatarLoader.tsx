import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const glbCache = new Map<string, Promise<THREE.Group | null>>();

function loadGlbScene(url: string): Promise<THREE.Group | null> {
  const cached = glbCache.get(url);
  if (cached) return cached;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const scene = gltf.scene;
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material && !Array.isArray(obj.material)) {
              const mat = obj.material as THREE.MeshStandardMaterial;
              if ('flatShading' in mat) {
                mat.flatShading = true;
                mat.needsUpdate = true;
              }
            }
          }
        });
        resolve(scene);
      },
      undefined,
      () => {
        // Fallback diam-diam ke avatar prosedural Kenney bila file .glb belum tersedia
        resolve(null);
      }
    );
  });

  glbCache.set(url, promise);
  return promise;
}

export interface GlbAvatarModelProps {
  url: string;
  pose?: 'standing' | 'seated';
  isMoving?: boolean;
  scale?: number;
  castShadow?: boolean;
  onFallback?: () => void;
}

/**
 * Loader opsional untuk file avatar `.glb` di `client/public/models/`.
 * Memastikan model tampil flat-shaded ringan dan otomatis fallback ke avatar prosedural Kenney bila file tidak ada.
 */
export const GlbAvatarModel: React.FC<GlbAvatarModelProps> = ({
  url,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  castShadow = true,
  onFallback,
}) => {
  const [clonedScene, setClonedScene] = useState<THREE.Group | null>(null);
  const groupRef = useRef<THREE.Group>(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    let active = true;
    void loadGlbScene(url).then((loaded) => {
      if (!active) return;
      if (!loaded) {
        setClonedScene(null);
        onFallback?.();
        return;
      }
      const clone = loaded.clone(true);
      clone.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = castShadow;
          obj.receiveShadow = true;
        }
      });
      setClonedScene(clone);
    });
    return () => {
      active = false;
    };
  }, [url, castShadow, onFallback]);

  useFrame((state, delta) => {
    if (!groupRef.current || !clonedScene) return;
    const dt = Math.min(delta, 0.08);
    if (pose === 'seated') {
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, -0.18, 0.15);
      groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, 0, 0.15);
      return;
    }
    if (isMoving) {
      phaseRef.current += dt * 10.5;
      groupRef.current.position.y = Math.abs(Math.sin(phaseRef.current)) * 0.06;
      groupRef.current.rotation.z = Math.sin(phaseRef.current) * 0.06;
    } else {
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 2.4) * 0.012;
      groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, 0, 0.15);
    }
  });

  if (!clonedScene) return null;

  return (
    <group ref={groupRef} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
};
