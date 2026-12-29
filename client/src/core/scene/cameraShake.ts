import * as THREE from 'three';

interface ShakeState {
  intensity: number;
  duration: number;
  elapsed: number;
  active: boolean;
}

const shakeState: ShakeState = {
  intensity: 0,
  duration: 0.4,
  elapsed: 0,
  active: false,
};

/**
 * Trigger a subtle damped camera shake for climax tabletop moments
 * (Hu, Capsa Bomb, Checkmate, Blackjack 21, Poker All-In Win).
 */
export function triggerCameraShake(intensity = 0.08, durationSec = 0.45): void {
  shakeState.intensity = Math.max(shakeState.intensity, intensity);
  shakeState.duration = Math.max(0.15, durationSec);
  shakeState.elapsed = 0;
  shakeState.active = true;
}

/**
 * Sample current damped camera shake offset into `out`.
 * Returns true if shake is currently active.
 */
export function sampleCameraShake(delta: number, out: THREE.Vector3): boolean {
  if (!shakeState.active) {
    out.set(0, 0, 0);
    return false;
  }

  shakeState.elapsed += Math.min(delta, 0.05);
  const progress = shakeState.elapsed / shakeState.duration;
  if (progress >= 1) {
    shakeState.active = false;
    shakeState.intensity = 0;
    out.set(0, 0, 0);
    return false;
  }

  const decay = (1 - progress) * (1 - progress);
  const amp = shakeState.intensity * decay;
  const t = shakeState.elapsed * 42;
  out.set(
    Math.sin(t * 1.13) * amp,
    Math.cos(t * 1.47) * amp * 0.65,
    Math.sin(t * 0.89 + 1.2) * amp * 0.6
  );
  return true;
}
