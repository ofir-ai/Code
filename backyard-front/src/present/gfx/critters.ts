import * as THREE from 'three';
import type { Settings } from '../../shared/save';
import type { TerrainGrid } from '../../shared/terrain';
import type { SimState } from '../../shared/types';
import type { MissionDef } from '../../shared/mission';
import { fogAt } from '../sightings';
import type { Lamp } from './lamps';
import type { ViewRect } from './scenery';

type Light = MissionDef['rules']['lighting'];

const DAY: readonly Light[] = ['morning', 'noon', 'afternoon', 'overcast', 'dawn'];
const DIM: readonly Light[] = ['night', 'dusk', 'mist', 'dawn'];
const LAMPLIT: readonly Light[] = ['night', 'dusk', 'mist', 'shed', 'lamplight'];

type Yard = Pick<MissionDef, 'map'> & { rules: Pick<MissionDef['rules'], 'lighting'> };

/** Which small animals live under this light. Pure decoration: the simulation knows nothing about them. */
export function population(mission: Yard, quality: Settings['quality']): { butterflies: number; ladybirds: number; fireflies: number; moths: number } {
  const { lighting } = mission.rules;
  const { backdrop, base } = mission.map;
  const outside = base !== 'earth' && !['kitchen', 'lounge', 'playroom', 'earth'].includes(backdrop);
  const share = quality === 'low' ? 0.5 : 1;
  const some = (yes: boolean, n: number) => (yes ? Math.round(n * share) : 0);
  return {
    butterflies: some(outside && DAY.includes(lighting), 9),
    ladybirds: some(outside && DAY.includes(lighting), 16),
    fireflies: some(outside && DIM.includes(lighting), 24),
    moths: some(LAMPLIT.includes(lighting), 8),
  };
}

/** Wings are too thin to be lit properly: how bright they are under each sky. */
const DAYLIGHT: Partial<Record<Light, number>> = { overcast: 0.8, dawn: 0.75 };
const WINGS = ['#e8a13a', '#f4efe0', '#5f93c9', '#d9603a', '#e9d25a'];

interface Critter {
  x: number;
  y: number;
  /** Height over the ground. */
  h: number;
  dir: number;
  /** Where it is heading. */
  tx: number;
  ty: number;
  t: number;
  beat: number;
  size: number;
  placed: boolean;
}

const fresh = (size: number): Critter => ({ x: 0, y: 0, h: 1, dir: Math.random() * 6.28, tx: 0, ty: 0, t: Math.random() * 10, beat: Math.random() * 10, size, placed: false });

/** One wing with half a body, along +x with the wing towards +z. */
function wingGeometry(): THREE.BufferGeometry {
  const outline = [
    // fore wing and hind wing as one fan around the shoulder
    [0.02, 0.02], [0.16, 0.12], [0.3, 0.36], [0.24, 0.52], [0.06, 0.46], [-0.04, 0.3],
    [-0.12, 0.38], [-0.26, 0.32], [-0.28, 0.16], [-0.12, 0.02],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], y: number, k: number[]) => {
    for (const [i, p] of [a, b, c].entries()) pos.push(p[0], y, p[1]), col.push(k[i], k[i], k[i]);
  };
  for (let i = 0; i < outline.length - 1; i++) tri([-0.02, 0], outline[i], outline[i + 1], 0, [1, 0.62, 0.62]);
  // Body: a flat dark bar, thick enough to be seen from above.
  tri([0.2, 0], [0, 0.045], [-0.24, 0], 0.03, [0.09, 0.09, 0.09]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A red dome with dots, a black head in front. */
function ladybirdGeometry(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, readonly [number, number, number]][] = [];
  const dome = new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1.1, 0.85, 0.95);
  parts.push([dome, [0.62, 0.05, 0.03]]);
  const head = new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  head.translate(0.52, 0, 0);
  parts.push([head, [0.015, 0.015, 0.015]]);
  for (const [x, z] of [[0.18, 0.24], [0.18, -0.24], [-0.2, 0.26], [-0.2, -0.26], [0, 0]]) {
    const dot = new THREE.SphereGeometry(0.11, 6, 4);
    dot.scale(1, 0.4, 1);
    const n = Math.hypot(x / 0.55, z / 0.475);
    dot.translate(x, 0.425 * Math.sqrt(Math.max(0, 1 - n * n)), z);
    parts.push([dot, [0.015, 0.015, 0.015]]);
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (const [g, c] of parts) {
    const flat = g.toNonIndexed();
    pos.push(...flat.getAttribute('position').array);
    nor.push(...flat.getAttribute('normal').array);
    for (let i = 0; i < flat.getAttribute('position').count; i++) col.push(...c);
    g.dispose();
    flat.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(1, 0, 0);

/**
 * The backyard goes about its day: butterflies over the lawn, ladybirds in the
 * grass, fireflies and moths after dark. They stay near the part of the map
 * that is on the screen, so a handful of them is enough for any size of map.
 */
export class CritterView {
  readonly group = new THREE.Group();
  private readonly wings: THREE.InstancedMesh | null = null;
  private readonly bugs: THREE.InstancedMesh | null = null;
  private readonly sparks: THREE.InstancedMesh | null = null;
  private readonly glow: THREE.InstancedBufferAttribute | null = null;
  private readonly flyers: Critter[] = [];
  private readonly crawlers: Critter[] = [];
  private readonly lights: Critter[] = [];
  private readonly butterflies: number;
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly tint = new THREE.Color();
  private readonly base: THREE.Color[] = [];
  private readonly at = { x: 0, y: 0 };
  /** The view was somewhere else a moment ago. */
  private jumped = true;

  constructor(mission: Yard, private readonly state: SimState, private readonly terrain: TerrainGrid, private readonly ground: (x: number, y: number) => number, quality: Settings['quality']) {
    const n = population(mission, quality);
    this.butterflies = n.butterflies;
    if (n.butterflies + n.moths) {
      this.wings = new THREE.InstancedMesh(wingGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), (n.butterflies + n.moths) * 2);
      for (let i = 0; i < n.butterflies; i++) this.flyers.push(fresh(1 + Math.random() * 0.45)), this.base.push(new THREE.Color(WINGS[i % WINGS.length]).multiplyScalar(DAYLIGHT[mission.rules.lighting] ?? 1));
      for (let i = 0; i < n.moths; i++) this.flyers.push(fresh(0.55 + Math.random() * 0.2)), this.base.push(new THREE.Color('#d8cba8').multiplyScalar(0.8));
      this.add(this.wings);
    }
    if (n.ladybirds) {
      this.bugs = new THREE.InstancedMesh(ladybirdGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), n.ladybirds);
      for (let i = 0; i < n.ladybirds; i++) this.crawlers.push(fresh(0.24 + Math.random() * 0.08));
      this.add(this.bugs);
    }
    if (n.fireflies) {
      const g = new THREE.PlaneGeometry(2, 2);
      this.glow = new THREE.InstancedBufferAttribute(new Float32Array(n.fireflies), 1);
      g.setAttribute('aGlow', this.glow);
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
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
            float r = length( vUv );
            float a = ( smoothstep( 0.2, 0.08, r ) + pow( max( 0.0, 1.0 - r ), 2.6 ) * 0.5 ) * vGlow;
            gl_FragColor = vec4( vec3( 0.86, 1.0, 0.34 ) * a, a );
          }`,
      });
      this.sparks = new THREE.InstancedMesh(g, material, n.fireflies);
      this.sparks.renderOrder = 10;
      for (let i = 0; i < n.fireflies; i++) this.lights.push(fresh(0.26 + Math.random() * 0.14));
      this.add(this.sparks);
    }
  }

  private add(mesh: THREE.InstancedMesh): void {
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = false;
    this.group.add(mesh);
  }

  /** A new spot: anywhere in a new view, else just outside its edge. */
  private place(c: Critter, view: ViewRect): void {
    const w = view.x1 - view.x0, d = view.y1 - view.y0;
    c.x = view.x0 + Math.random() * w;
    c.y = view.y0 + Math.random() * d;
    if (c.placed && !this.jumped) {
      if (Math.random() < 0.5) c.x = Math.random() < 0.5 ? view.x0 - 1 : view.x1 + 1;
      else c.y = view.y0 - 1;
    }
    c.placed = true;
    c.t = 0;
  }
  private far(c: Critter, view: ViewRect): boolean {
    return !c.placed || c.x < view.x0 - 5 || c.x > view.x1 + 5 || c.y < view.y0 - 5 || c.y > view.y1 + 4;
  }
  /** Bright where somebody is looking, dim where nobody is, gone where nobody has been. */
  private seen(x: number, y: number): number {
    const { width, height } = this.terrain;
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return [0, 0.45, 1][fogAt(this.state, width, x, y)];
  }
  private free(x: number, y: number): boolean {
    const { width, height, blocked } = this.terrain;
    return x > 1 && y > 1 && x < width - 1 && y < height - 1 && !blocked[Math.floor(y) * width + Math.floor(x)];
  }

  /** `watch` holds the positions of units on the screen: x, y, x, y ... */
  update(dt: number, view: ViewRect, lamps: readonly Lamp[], watch: ArrayLike<number>, watchCount: number): void {
    const x = (view.x0 + view.x1) / 2, y = (view.y0 + view.y1) / 2;
    this.jumped = Math.hypot(x - this.at.x, y - this.at.y) > 5;
    this.at.x = x;
    this.at.y = y;
    this.fly(dt, view, lamps, watch, watchCount);
    this.crawl(dt, view);
    this.shine(dt, view);
  }

  private fly(dt: number, view: ViewRect, lamps: readonly Lamp[], watch: ArrayLike<number>, watchCount: number): void {
    if (!this.wings) return;
    this.flyers.forEach((c, i) => {
      const moth = i >= this.butterflies;
      c.t -= dt;
      c.beat += dt * (moth ? 26 : 13 + 5 * Math.sin(c.t * 1.7 + i));
      let lamp: Lamp | undefined;
      if (moth) {
        lamp = lamps.length ? lamps[(i * 7) % lamps.length] : undefined;
        if (lamp) {
          // Round and round the light, never quite the same way twice.
          const a = c.beat * 0.09 * (i % 2 ? 1 : -1) + i;
          const r = 0.7 + 0.5 * Math.sin(c.beat * 0.041 + i * 2);
          const x = lamp.x + Math.cos(a) * r, y = lamp.y + Math.sin(a) * r;
          c.dir = Math.atan2(y - c.y, x - c.x);
          c.x = x;
          c.y = y;
          c.h = 2 + 0.6 * Math.sin(c.beat * 0.11 + i);
        }
      } else {
        if (this.far(c, view)) this.place(c, view), (c.h = 1.4);
        for (let k = i % 3; k * 2 < watchCount; k += 3) {
          const dx = c.x - watch[k * 2], dy = c.y - watch[k * 2 + 1];
          const near = dx * dx + dy * dy;
          if (near > 5 || near < 1e-4) continue;
          // Startled: up and away.
          c.tx = c.x + (dx / Math.sqrt(near)) * 6;
          c.ty = c.y + (dy / Math.sqrt(near)) * 6;
          c.t = 1.5;
          c.h = Math.min(3.4, c.h + dt * 2.5);
          break;
        }
        if (c.t <= 0) {
          c.t = 1.4 + Math.random() * 2.6;
          c.tx = c.x + (Math.random() - 0.5) * 11;
          c.ty = c.y + (Math.random() - 0.5) * 9;
        }
        const want = Math.atan2(c.ty - c.y, c.tx - c.x);
        const turn = Math.atan2(Math.sin(want - c.dir), Math.cos(want - c.dir));
        c.dir += turn * Math.min(1, dt * 3) + Math.sin(c.beat * 0.23 + i) * dt * 1.6;
        const v = 1.7 + 0.7 * Math.sin(c.beat * 0.4);
        c.x += Math.cos(c.dir) * v * dt;
        c.y += Math.sin(c.dir) * v * dt;
        c.h += (1.5 + 0.5 * Math.sin(c.t * 1.3 + i * 2) - c.h) * Math.min(1, dt * 0.9);
      }
      const light = moth && !lamp ? 0 : this.seen(c.x, c.y);
      const flap = 0.15 + 0.95 * Math.abs(Math.sin(c.beat));
      this.p.set(c.x, Math.max(0, this.ground(c.x, c.y)) + c.h + 0.1 * Math.sin(c.beat), c.y);
      this.tint.copy(this.base[i]).multiplyScalar(light * (1.1 - flap * 0.35));
      for (const side of [1, -1]) {
        this.q.setFromAxisAngle(UP, -c.dir).multiply(this.roll.setFromAxisAngle(FORWARD, -side * flap));
        this.s.set(c.size, c.size, c.size * side).multiplyScalar(light ? 1 : 0);
        this.wings!.setMatrixAt(i * 2 + (side > 0 ? 0 : 1), this.m.compose(this.p, this.q, this.s));
        this.wings!.setColorAt(i * 2 + (side > 0 ? 0 : 1), this.tint);
      }
    });
    this.wings.instanceMatrix.needsUpdate = true;
    this.wings.instanceColor!.needsUpdate = true;
  }

  private crawl(dt: number, view: ViewRect): void {
    if (!this.bugs) return;
    this.crawlers.forEach((c, i) => {
      if (this.far(c, view)) {
        this.place(c, view);
        if (!this.free(c.x, c.y)) c.placed = false; // try again in the next frame
      }
      c.t -= dt;
      if (c.t <= 0) {
        // Walk a little, think a little.
        c.t = 1 + Math.random() * 3.5;
        c.beat = Math.random() < 0.3 ? 0 : 0.25 + Math.random() * 0.3;
        c.tx = (Math.random() - 0.5) * 1.2;
      }
      if (c.beat) {
        c.dir += c.tx * dt;
        const x = c.x + Math.cos(c.dir) * c.beat * dt, y = c.y + Math.sin(c.dir) * c.beat * dt;
        if (this.free(x, y)) (c.x = x), (c.y = y);
        else c.dir += 2.4 * dt + 0.4;
      }
      const light = c.placed ? this.seen(c.x, c.y) : 0;
      this.p.set(c.x, this.ground(c.x, c.y) + 0.05, c.y);
      this.bugs!.setMatrixAt(i, this.m.compose(this.p, this.q.setFromAxisAngle(UP, -c.dir), this.s.setScalar(light ? c.size : 0)));
      this.bugs!.setColorAt(i, this.tint.setScalar(light));
    });
    this.bugs.instanceMatrix.needsUpdate = true;
    this.bugs.instanceColor!.needsUpdate = true;
  }

  private shine(dt: number, view: ViewRect): void {
    if (!this.sparks || !this.glow) return;
    const data = this.glow.array as Float32Array;
    this.lights.forEach((c, i) => {
      if (this.far(c, view)) this.place(c, view), (c.beat = Math.random() * 6);
      c.beat += dt;
      c.dir += Math.sin(c.beat * 0.7 + i) * dt * 1.3;
      c.x += Math.cos(c.dir) * 0.55 * dt;
      c.y += Math.sin(c.dir) * 0.55 * dt;
      // A slow swell, then darkness for a while.
      const phase = Math.max(0, Math.sin(c.beat * 1.25 + i * 1.9));
      const inside = c.x > 0 && c.y > 0 && c.x < this.terrain.width && c.y < this.terrain.height;
      data[i] = inside ? phase * phase * 0.95 : 0;
      this.m.makeScale(c.size, c.size, c.size).setPosition(c.x, this.ground(c.x, c.y) + 0.7 + 0.5 * Math.sin(c.beat * 0.6 + i), c.y);
      this.sparks!.setMatrixAt(i, this.m);
    });
    this.sparks.instanceMatrix.needsUpdate = true;
    this.glow.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.wings, this.bugs, this.sparks]) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
