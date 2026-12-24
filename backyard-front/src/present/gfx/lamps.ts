import * as THREE from 'three';
import { LAMP_MARGIN, type WorldUniforms } from './world';

export interface Lamp {
  x: number;
  y: number;
  radius: number;
  /** #rrggbb */
  color: string;
  strength: number;
}

const PX = 3;

/**
 * All static light pools baked into one small world-space texture. Where pools
 * overlap the brightest wins, so a crowded base never gets brighter than the
 * middle of a single lamp.
 */
export class LampView {
  private readonly canvas = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private key = '';

  constructor(width: number, height: number, world: WorldUniforms) {
    this.canvas.width = (width + LAMP_MARGIN * 2) * PX;
    this.canvas.height = (height + LAMP_MARGIN * 2) * PX;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    world.uLamps.value = this.texture;
  }

  set(lamps: readonly Lamp[]): void {
    let key = '';
    for (const l of lamps) key += `${l.x},${l.y},${l.radius},${l.color},${l.strength};`;
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.globalCompositeOperation = 'lighten';
    for (const l of lamps) {
      const x = (l.x + LAMP_MARGIN) * PX;
      const y = (l.y + LAMP_MARGIN) * PX;
      const r = l.radius * PX;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      // Strength scales the colour itself: 'lighten' compares channels, so
      // using alpha here would blend with what is already painted.
      const [cr, cg, cb] = [1, 3, 5].map((i) => parseInt(l.color.slice(i, i + 2), 16) * Math.min(1, l.strength));
      for (const [at, k] of [[0, 1], [0.18, 0.94], [0.45, 0.66], [0.75, 0.25], [1, 0]] as const) gr.addColorStop(at, `rgb(${Math.round(cr * k)},${Math.round(cg * k)},${Math.round(cb * k)})`);
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
