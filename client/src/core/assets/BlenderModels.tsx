import React, { Component, useMemo } from 'react';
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

interface BlenderModelErrorBoundaryState {
  hasError: boolean;
}

class BlenderModelErrorBoundary extends Component<
  { url: string; children: React.ReactNode },
  BlenderModelErrorBoundaryState
> {
  state: BlenderModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): BlenderModelErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.warn(`[BlenderStaticModel] Gagal merender model ${this.props.url}:`, error);
  }

  componentDidUpdate(prevProps: { url: string }): void {
    if (prevProps.url !== this.props.url && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const BlenderStaticModelInner: React.FC<BlenderStaticModelProps> = ({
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

/**
 * Renders any static Draco-compressed Blender .glb asset with clean cloned hierarchy
 * and an ErrorBoundary so a failed GLB never crashes the React app.
 */
export const BlenderStaticModel: React.FC<BlenderStaticModelProps> = (props) => (
  <BlenderModelErrorBoundary url={props.url}>
    <BlenderStaticModelInner {...props} />
  </BlenderModelErrorBoundary>
);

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
