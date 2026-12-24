import * as THREE from 'three';
import { LAMP_MARGIN, type WorldUniforms } from './world';

export interface Lamp {
  x: number;
  y: number;
  radius: number;
  /** CSS colour. */
  color: string;
  strength: number;
}

const PX = 3;

/** All static light pools baked into one small world-space texture. */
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
    g.globalCompositeOperation = 'lighter';
    for (const l of lamps) {
      const x = (l.x + LAMP_MARGIN) * PX;
      const y = (l.y + LAMP_MARGIN) * PX;
      const r = l.radius * PX;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, l.color);
      gr.addColorStop(1, '#000');
      g.globalAlpha = Math.min(1, l.strength);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
