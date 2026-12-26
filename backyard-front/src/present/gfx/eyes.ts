import * as THREE from 'three';
import type { SimState } from '../../shared/types';
import type { TerrainGrid } from '../../shared/terrain';
import { fogAt } from '../sightings';
import type { ViewRect } from './scenery';

const PAIRS = 5;

interface Pair {
  x: number;
  y: number;
  gap: number;
  size: number;
  /** Seconds since it opened its eyes; negative while waiting. */
  t: number;
  life: number;
  blink: number;
}

/**
 * Something looks back out of the dark. Pure stage dressing: pairs of eyes
 * that open where nobody can see, blink, and close as soon as somebody comes.
 */
export class EyesView {
  readonly mesh: THREE.InstancedMesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly pairs: Pair[] = [];
  private readonly glow: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();

  constructor(private readonly state: SimState, private readonly terrain: TerrainGrid, private readonly ground: (x: number, y: number) => number) {
    const g = new THREE.PlaneGeometry(2, 2);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(PAIRS * 2), 1);
    g.setAttribute('aGlow', this.glow);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aGlow; varying vec2 vUv; varying float vGlow;
        void main() {
          vUv = position.xy; vGlow = aGlow;
          vec4 mv = viewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          mv.xy += position.xy * vec2( instanceMatrix[0][0] );
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vGlow;
        void main() {
          float lid = smoothstep( vGlow, vGlow * 0.7 - 0.02, abs( vUv.y ) * 2.6 );
          float r = length( vUv );
          float a = ( smoothstep( 0.42, 0.26, r ) * 0.95 + pow( max( 0.0, 1.0 - r ), 2.2 ) * 0.35 ) * lid * step( 0.01, vGlow );
          gl_FragColor = vec4( vec3( 0.72, 1.0, 0.42 ) * a, a );
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.material, PAIRS * 2);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    for (let i = 0; i < PAIRS; i++) this.pairs.push({ x: 0, y: 0, gap: 0.2, size: 0.12, t: -3 - i * 3.5 - Math.random() * 5, life: 0, blink: 0 });
  }

  private place(p: Pair, view: ViewRect): boolean {
    const { state, terrain } = this;
    for (let i = 0; i < 12; i++) {
      const x = view.x0 + 3 + Math.random() * (view.x1 - view.x0 - 6);
      const y = view.y0 + 3 + Math.random() * (view.y1 - view.y0 - 9);
      if (x < 2 || y < 2 || x > terrain.width - 2 || y > terrain.height - 2) continue;
      if (terrain.blocked[Math.floor(y) * terrain.width + Math.floor(x)] || !this.dark(x, y)) continue;
      if (this.pairs.some((o) => o !== p && o.t >= 0 && Math.hypot(o.x - x, o.y - y) < 5)) continue;
      for (const u of state.units.values()) if (Math.hypot(u.x - x, u.y - y) < 5) return false;
      p.x = x;
      p.y = y;
      return true;
    }
    return false;
  }

  /** The tile and everything next to it is out of sight. */
  private dark(x: number, y: number): boolean {
    const { width } = this.terrain;
    for (const [dx, dy] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) if (fogAt(this.state, width, x + dx, y + dy) === 2) return false;
    return true;
  }

  update(dt: number, view: ViewRect): void {
    const data = this.glow.array as Float32Array;
    this.pairs.forEach((p, i) => {
      p.t += dt;
      if (p.t >= 0 && p.life === 0) {
        if (this.place(p, view)) {
          p.life = 2.2 + Math.random() * 3.2;
          p.gap = 0.17 + Math.random() * 0.1;
          p.size = 0.2 + Math.random() * 0.1;
          p.blink = 0.7 + Math.random() * 1.1;
        } else p.t = -1.5;
      }
      let open = 0;
      if (p.t >= 0 && p.life > 0) {
        if (p.t > 0.3 && p.t < p.life - 0.25 && !this.dark(p.x, p.y)) p.life = p.t + 0.12;
        open = Math.min(1, p.t * 4, (p.life - p.t) * 8);
        const b = (p.t % (p.blink + 0.9)) - p.blink;
        if (b > 0 && b < 0.16) open *= Math.abs(b - 0.08) / 0.08;
        if (p.t >= p.life) {
          p.t = -3 - Math.random() * 9;
          p.life = 0;
          open = 0;
        }
      }
      const h = this.ground(p.x, p.y) + 0.55;
      for (const s of [0, 1]) {
        this.m.makeScale(p.size, p.size, p.size).setPosition(p.x + (s ? p.gap : -p.gap), h, p.y);
        this.mesh.setMatrixAt(i * 2 + s, this.m);
        data[i * 2 + s] = Math.max(0, open);
      }
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.glow.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}
