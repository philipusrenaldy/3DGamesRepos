import React, { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { BLENDER_MODELS, DRACO_DECODER_PATH } from './blenderAssets';

export interface BlenderStaticModelProps {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Renders any static Draco-compressed Blender .glb asset with clean cloned hierarchy
 * so multiple instances (chairs, plants, sofas, tables) can coexist without stealing nodes.
 */
export const BlenderStaticModel: React.FC<BlenderStaticModelProps> = ({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
}) => {
  const gltf = useGLTF(url, DRACO_DECODER_PATH);

  const cloned = useMemo(() => {
    const root = gltf.scene.clone(true);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
        mesh.frustumCulled = false;
      }
    });
    return root;
  }, [gltf.scene, castShadow, receiveShadow]);

  return (
    <primitive
      object={cloned}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
};

export const BlenderLuxuryChair: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, castShadow = true }) => (
  <BlenderStaticModel
    url={BLENDER_MODELS.chairLuxury}
    position={position}
    rotation={rotation}
    scale={scale}
    castShadow={castShadow}
    receiveShadow
  />
);

export const BlenderGameTable: React.FC<{
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  castShadow?: boolean;
}> = ({ url, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, castShadow = true }) => (
  <BlenderStaticModel
    url={url}
    position={position}
    rotation={rotation}
    scale={scale}
    castShadow={castShadow}
    receiveShadow
  />
);
