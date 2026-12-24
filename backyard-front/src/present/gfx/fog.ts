import * as THREE from 'three';
import { FOG_EXPLORED, FOG_VISIBLE, type SimState } from '../../shared/types';
import type { WorldUniforms } from './world';

/**
 * Fog of war as a one-texel-per-tile texture. Values ease towards the sim's
 * fog so the edge of vision glides instead of snapping tile by tile.
 */
export class FogView {
  private readonly target: Float32Array;
  private readonly shown: Float32Array;
  private readonly bytes: Uint8Array;
  private readonly texture: THREE.DataTexture;
  private version = -1;
  private settling = true;

  constructor(private readonly width: number, private readonly height: number, private readonly world: WorldUniforms) {
    const n = width * height;
    this.target = new Float32Array(n);
    this.shown = new Float32Array(n);
    this.bytes = new Uint8Array(n);
    this.texture = new THREE.DataTexture(this.bytes, width, height, THREE.RedFormat);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1;
    world.uFow.value = this.texture;
    world.uMap.value.z = 1;
  }

  update(state: SimState, dt: number, instant = false): void {
    if (state.fogVersion !== this.version) {
      this.version = state.fogVersion;
      this.retarget(state.fog);
      this.settling = true;
    }
    if (!this.settling) return;
    const { target, shown, bytes } = this;
    const k = instant ? 1 : 1 - Math.exp(-dt * 7);
    let moving = false;
    for (let i = 0; i < shown.length; i++) {
      const d = target[i] - shown[i];
      if (d > 0.004 || d < -0.004) {
        shown[i] += d * k;
        moving = true;
      } else shown[i] = target[i];
      bytes[i] = shown[i] * 255;
    }
    this.settling = moving;
    this.texture.needsUpdate = true;
  }

  private retarget(fog: Uint8Array): void {
    const { width: w, height: h, target } = this;
    const v = (i: number, j: number) => {
      const f = fog[Math.max(0, Math.min(h - 1, j)) * w + Math.max(0, Math.min(w - 1, i))];
      return f === FOG_VISIBLE ? 1 : f === FOG_EXPLORED ? 0.5 : 0;
    };
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        // Small blur rounds the tile corners.
        target[j * w + i] = v(i, j) * 0.4 + (v(i - 1, j) + v(i + 1, j) + v(i, j - 1) + v(i, j + 1)) * 0.15;
      }
  }

  dispose(): void {
    this.world.uMap.value.z = 0;
    this.texture.dispose();
  }
}

export function fogAt(state: SimState, width: number, x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const height = state.fog.length / width;
  if (i < 0 || j < 0 || i >= width || j >= height) return 0;
  return state.fog[j * width + i];
}
