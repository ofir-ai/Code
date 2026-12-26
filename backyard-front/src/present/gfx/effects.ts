import * as THREE from 'three';
import type { ShotKind } from '../../shared/events';
import { Instance, ModelBatch, composeMatrix } from './material';
import { ModelBuilder } from './geo';
import { TOY } from './palette';
import { cachedModel } from './cache';
import { corkModel } from './models-soldiers';
import { WORLD_PARS, type WorldUniforms } from './world';

const MAX_PARTICLES = 1400;
const MAX_BEAMS = 220;

/** Sprite shapes drawn in the fragment shader. */
export const SPRITE = { soft: 0, puff: 1, ring: 2, spark: 3, star: 4, drop: 5 } as const;

type Rgb = readonly [number, number, number];

export interface ParticleInit {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  gravity?: number;
  drag?: number;
  life: number;
  size: number;
  grow?: number;
  color: Rgb;
  alpha?: number;
  /** 0 = normal blending, 1 = additive. */
  add?: number;
  shape?: number;
  spin?: number;
}

/** Camera-facing sprites in one draw call, simulated on the CPU without garbage. */
class Particles {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
  private readonly c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
  private readonly all = [this.a, this.b, this.c];
  /** x y z vx vy vz gravity drag age life size grow r g b alpha add shape rot spin */
  private readonly p = new Float32Array(MAX_PARTICLES * 20);
  private count = 0;

  constructor(world: WorldUniforms) {
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    ['aA', 'aB', 'aC'].forEach((n, i) => this.geometry.setAttribute(n, this.all[i].setUsage(THREE.DynamicDrawUsage)));
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...world },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
        varying vec2 vUv; varying vec4 vC; varying vec2 vK; varying vec3 vP;
        void main() {
          vUv = position.xy; vC = aB; vK = aC.xy; vP = aA.xyz;
          float c = cos( aC.z ), s = sin( aC.z );
          vec4 mv = viewMatrix * vec4( aA.xyz, 1.0 );
          mv.xy += vec2( position.x * c - position.y * s, position.x * s + position.y * c ) * aA.w;
          mv.z += aA.w * 0.6;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vC; varying vec2 vK; varying vec3 vP;
        ${WORLD_PARS}
        void main() {
          float r = length( vUv ); float a = 0.0; int s = int( vK.y + 0.5 );
          if ( s == 0 ) a = pow( max( 0.0, 1.0 - r ), 1.6 );
          else if ( s == 1 ) {
            float g = atan( vUv.y, vUv.x + 1e-5 );
            float lob = 0.78 + 0.13 * sin( g * 5.0 ) + 0.06 * sin( g * 9.0 + 1.0 );
            a = smoothstep( lob, lob - 0.42, r );
          }
          else if ( s == 2 ) a = smoothstep( 0.7, 0.84, r ) * smoothstep( 1.0, 0.88, r );
          else if ( s == 3 ) a = smoothstep( 1.0, 0.0, abs( vUv.x ) ) * smoothstep( 0.22, 0.0, abs( vUv.y ) );
          else if ( s == 4 ) { float k = abs( vUv.x * vUv.y ); a = smoothstep( 0.09, 0.0, k ) * smoothstep( 1.0, 0.1, r ); }
          else a = smoothstep( 1.0, 0.75, r );
          a *= vC.a;
          if ( a < 0.004 ) discard;
          vec3 col = vC.rgb;
          if ( s == 1 ) col *= 0.96 - vUv.y * 0.14 - vUv.x * 0.1;
          col += bfLamp( vP, vec3( 0.0, 1.0, 0.0 ) ) * col * 0.4 * ( 1.0 - vK.x );
          gl_FragColor = vec4( col, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * a, a * ( 1.0 - vK.x ) );
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  emit(i: ParticleInit): void {
    let n = this.count;
    if (n >= MAX_PARTICLES) n = Math.floor(Math.random() * MAX_PARTICLES);
    else this.count++;
    const p = this.p;
    const o = n * 20;
    p[o] = i.x;
    p[o + 1] = i.y;
    p[o + 2] = i.z;
    p[o + 3] = i.vx ?? 0;
    p[o + 4] = i.vy ?? 0;
    p[o + 5] = i.vz ?? 0;
    p[o + 6] = i.gravity ?? 0;
    p[o + 7] = i.drag ?? 0;
    p[o + 8] = 0;
    p[o + 9] = i.life;
    p[o + 10] = i.size;
    p[o + 11] = i.grow ?? 0;
    p[o + 12] = i.color[0];
    p[o + 13] = i.color[1];
    p[o + 14] = i.color[2];
    p[o + 15] = i.alpha ?? 1;
    p[o + 16] = i.add ?? 0;
    p[o + 17] = i.shape ?? SPRITE.soft;
    p[o + 18] = Math.random() * 6.28;
    p[o + 19] = i.spin ?? 0;
  }

  update(dt: number): void {
    const { p } = this;
    const A = this.a.array as Float32Array;
    const B = this.b.array as Float32Array;
    const C = this.c.array as Float32Array;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 20;
      const age = p[o + 8] + dt;
      if (age >= p[o + 9]) continue;
      p[o + 8] = age;
      const k = Math.max(0, 1 - p[o + 7] * dt);
      p[o + 4] -= p[o + 6] * dt;
      p[o + 3] *= k;
      p[o + 4] *= k;
      p[o + 5] *= k;
      p[o] += p[o + 3] * dt;
      p[o + 1] += p[o + 4] * dt;
      p[o + 2] += p[o + 5] * dt;
      p[o + 10] += p[o + 11] * dt;
      p[o + 18] += p[o + 19] * dt;
      if (n !== i) p.copyWithin(n * 20, o, o + 20);
      const s = n * 20;
      const q = n * 4;
      const t = age / p[s + 9];
      A[q] = p[s];
      A[q + 1] = p[s + 1];
      A[q + 2] = p[s + 2];
      A[q + 3] = p[s + 10];
      B[q] = p[s + 12];
      B[q + 1] = p[s + 13];
      B[q + 2] = p[s + 14];
      B[q + 3] = p[s + 15] * (1 - t * t) * Math.min(1, t * 14 + 0.35);
      C[q] = p[s + 16];
      C[q + 1] = p[s + 17];
      C[q + 2] = p[s + 18];
      n++;
    }
    this.count = n;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    for (const at of this.all) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, n * 4);
      at.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Tracers and arcs: quads stretched between two points. */
class Beams {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BEAMS * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BEAMS * 4), 4);
  private readonly c = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BEAMS * 4), 4);
  private readonly all = [this.a, this.b, this.c];
  /** ax ay az bx by bz width life age r g b travel */
  private readonly p = new Float32Array(MAX_BEAMS * 13);
  private count = 0;

  constructor() {
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    ['aA', 'aB', 'aC'].forEach((n, i) => this.geometry.setAttribute(n, this.all[i].setUsage(THREE.DynamicDrawUsage)));
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
        varying vec2 vUv; varying vec4 vC;
        void main() {
          vUv = position.xy; vC = aC;
          vec4 a = viewMatrix * vec4( aA.xyz, 1.0 ); vec4 b = viewMatrix * vec4( aB.xyz, 1.0 );
          vec3 d = normalize( b.xyz - a.xyz + 1e-5 );
          vec3 s = normalize( cross( d, normalize( mix( a.xyz, b.xyz, position.x ) ) ) );
          vec4 p = mix( a, b, position.x ); p.xyz += s * position.y * aA.w;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec4 vC;
        void main() {
          float e = 1.0 - abs( vUv.y );
          vec3 c = mix( vC.rgb, vec3( 1.0 ), pow( e, 4.0 ) * 0.7 ) * pow( e, 1.3 ) * vC.a;
          gl_FragColor = vec4( c, 0.0 );
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
  }

  /** `travel` > 0 makes a short streak fly from a to b. */
  emit(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, life: number, c: Rgb, travel = 0): void {
    if (this.count >= MAX_BEAMS) return;
    const o = this.count++ * 13;
    const p = this.p;
    p[o] = ax;
    p[o + 1] = ay;
    p[o + 2] = az;
    p[o + 3] = bx;
    p[o + 4] = by;
    p[o + 5] = bz;
    p[o + 6] = width;
    p[o + 7] = life;
    p[o + 8] = 0;
    p[o + 9] = c[0];
    p[o + 10] = c[1];
    p[o + 11] = c[2];
    p[o + 12] = travel;
  }

  update(dt: number): void {
    const { p } = this;
    const A = this.a.array as Float32Array;
    const B = this.b.array as Float32Array;
    const C = this.c.array as Float32Array;
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 13;
      p[o + 8] += dt;
      if (p[o + 8] >= p[o + 7]) continue;
      if (n !== i) p.copyWithin(n * 13, o, o + 13);
      const s = n * 13;
      const t = p[s + 8] / p[s + 7];
      const q = n * 4;
      const f0 = p[s + 12] ? Math.max(0, t * 1.25 - 0.3) : 0;
      const f1 = p[s + 12] ? Math.min(1, t * 1.25 + 0.05) : 1;
      for (let k = 0; k < 3; k++) {
        A[q + k] = p[s + k] + (p[s + 3 + k] - p[s + k]) * f0;
        B[q + k] = p[s + k] + (p[s + 3 + k] - p[s + k]) * f1;
      }
      A[q + 3] = p[s + 6];
      C[q] = p[s + 9];
      C[q + 1] = p[s + 10];
      C[q + 2] = p[s + 11];
      C[q + 3] = p[s + 12] ? 1 : 1 - t;
      n++;
    }
    this.count = n;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) for (const at of this.all) at.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface Projectile {
  kind: ShotKind;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  t: number;
  travel: number;
  arc: number;
  spin: number;
}

interface Chunk {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  sx: number;
  sy: number;
  size: number;
  life: number;
  color: Rgb;
  floor: number;
}

const DUST: Rgb = [0.42, 0.33, 0.21];
const SMOKE: Rgb = [0.13, 0.12, 0.11];
const FLASH: Rgb = [1.7, 1.1, 0.35];
const ACID: Rgb = [0.62, 0.7, 0.08];
const MIST: Rgb = [0.62, 0.82, 0.78];
const ZAP: Rgb = [0.62, 0.5, 1.9];
const TRACER: Rgb = [2.0, 1.35, 0.45];
const FOAM: Rgb = [0.86, 0.95, 1.0];
const SKY_ACID: Rgb = [0.12, 0.72, 0.9];
const FLAK: Rgb = [0.5, 1.5, 2.0];

const chunkModel = () =>
  cachedModel('fx:chunk', () => {
    const b = new ModelBuilder();
    b.box(1, 0.6, 0.8, { color: '#ffffff', rough: 0.4, tint: 1 }, {}, 0.12);
    return b.build();
  });
const capModel = () =>
  cachedModel('fx:cap', () => {
    const b = new ModelBuilder();
    b.lathe([[0.2, 0], [0.21, 0.08], [0.17, 0.13], [0, 0.14]], TOY.red, {}, 14, 40);
    b.lathe([[0, 0.02], [0.19, 0]], TOY.brass, {}, 14);
    return b.build();
  });
const shellModel = () =>
  cachedModel('fx:shell', () => {
    const b = new ModelBuilder();
    b.lathe([[0, -0.2], [0.1, -0.2], [0.11, 0.05], [0.05, 0.2], [0, 0.24]], TOY.brass, { rz: -Math.PI / 2 }, 10, 40);
    return b.build();
  });
const globModel = () =>
  cachedModel('fx:glob', () => {
    const b = new ModelBuilder();
    b.ball(0.17, { color: '#c9d62a', rough: 0.12, glow: 0.18 }, { sx: 1.25 }, 10, 8);
    b.ball(0.08, { color: '#c9d62a', rough: 0.12, glow: 0.18 }, { x: -0.24 }, 7, 5);
    return b.build();
  });

const foamModel = () =>
  cachedModel('fx:foam', () => {
    const b = new ModelBuilder();
    b.ball(0.2, { color: '#e4f5ff', rough: 0.85 }, {}, 10, 8);
    for (const [x, y, z] of [[0.13, 0.08, 0.06], [-0.12, 0.05, -0.1], [0.02, -0.12, 0.1], [-0.05, 0.13, 0.08]]) b.ball(0.12, { color: '#cfe9f7', rough: 0.85 }, { x, y, z }, 8, 6);
    return b.build();
  });

const rand = (a: number, b: number): number => a + (b - a) * Math.random();

/** Short-lived visuals. Purely cosmetic, so plain Math.random is fine here. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly particles: Particles;
  private readonly beams = new Beams();
  private readonly caps: ModelBatch;
  private readonly shells: ModelBatch;
  private readonly corks: ModelBatch;
  private readonly globs: ModelBatch;
  private readonly foams: ModelBatch;
  private readonly debris: ModelBatch;
  private readonly projectiles: Projectile[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly inst = new Instance();

  constructor(world: WorldUniforms, private readonly ground: (x: number, y: number) => number) {
    this.particles = new Particles(world);
    this.caps = new ModelBatch(capModel(), world, { capacity: 8 });
    this.shells = new ModelBatch(shellModel(), world, { capacity: 8 });
    this.corks = new ModelBatch(cachedModel('fx:cork', corkModel), world, { capacity: 8 });
    this.globs = new ModelBatch(globModel(), world, { capacity: 8 });
    this.foams = new ModelBatch(foamModel(), world, { capacity: 8 });
    this.debris = new ModelBatch(chunkModel(), world, { capacity: 64 });
    this.group.add(this.particles.mesh, this.beams.mesh, this.caps.group, this.shells.group, this.corks.group, this.globs.group, this.foams.group, this.debris.group);
  }

  emit(i: ParticleInit): void {
    this.particles.emit(i);
  }

  dust(x: number, y: number, n = 5, size = 0.35, color = DUST, speed = 1.1): void {
    const z = this.ground(x, y);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const s = speed * rand(0.4, 1);
      this.particles.emit({
        x: x + Math.cos(a) * 0.15, y: z + 0.15, z: y + Math.sin(a) * 0.15, vx: Math.cos(a) * s, vy: rand(0.3, 1), vz: Math.sin(a) * s,
        drag: 2.2, life: rand(0.45, 0.9), size: size * rand(0.6, 1.1), grow: size * 1.1, color, alpha: 0.5, shape: SPRITE.puff, spin: rand(-0.6, 0.6),
      });
    }
  }

  smoke(x: number, h: number, y: number, size = 0.5, color = SMOKE): void {
    this.particles.emit({
      x, y: h, z: y, vx: rand(0.1, 0.45), vy: rand(0.8, 1.4), vz: rand(-0.2, 0.1), drag: 0.35, life: rand(1.4, 2.4),
      size: size * rand(0.6, 1), grow: size * 0.65, color, alpha: 0.42, shape: SPRITE.puff, spin: rand(-0.5, 0.5),
    });
  }

  sparks(x: number, h: number, y: number, n: number, color: Rgb, speed = 3): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      this.particles.emit({
        x, y: h, z: y, vx: Math.cos(a) * rand(0.3, 1) * speed, vy: rand(0.4, 1.1) * speed, vz: Math.sin(a) * rand(0.3, 1) * speed,
        gravity: 9, life: rand(0.25, 0.6), size: rand(0.06, 0.13), color, add: 1,
      });
    }
  }

  ring(x: number, h: number, y: number, size: number, color: Rgb, life = 0.35, add = 1): void {
    this.particles.emit({ x, y: h, z: y, life, size: size * 0.25, grow: (size / life) * 0.9, color, alpha: 0.8, add, shape: SPRITE.ring });
  }

  shatter(x: number, h: number, y: number, n: number, colors: readonly Rgb[], size: number, speed: number): void {
    const floor = this.ground(x, y);
    for (let i = 0; i < n && this.chunks.length < 200; i++) {
      const a = Math.random() * 6.28;
      const s = speed * rand(0.35, 1);
      this.chunks.push({
        x: x + Math.cos(a) * 0.2, y: h + rand(0, 0.4), z: y + Math.sin(a) * 0.2,
        vx: Math.cos(a) * s, vy: rand(0.6, 1.4) * speed, vz: Math.sin(a) * s,
        rx: rand(0, 6), ry: rand(0, 6), sx: rand(-9, 9), sy: rand(-9, 9),
        size: size * rand(0.5, 1.2), life: rand(1.6, 2.8), color: colors[i % colors.length], floor,
      });
    }
  }

  muzzle(x: number, h: number, y: number, angle: number, big: number): void {
    this.particles.emit({ x, y: h, z: y, life: 0.07, size: 0.3 * big, color: FLASH, add: 1, shape: SPRITE.star });
    this.particles.emit({ x, y: h, z: y, life: 0.09, size: 0.36 * big, color: [1.2, 0.6, 0.15], add: 1 });
    this.particles.emit({
      x, y: h, z: y, vx: Math.cos(angle) * 0.7, vy: 0.5, vz: Math.sin(angle) * 0.7, drag: 2, life: 0.5,
      size: 0.13 * big, grow: 0.4 * big, color: [0.6, 0.58, 0.52], alpha: 0.3, shape: SPRITE.puff,
    });
  }

  /** Puffs of toy foam that swell, settle and stay for a moment. */
  foam(x: number, h: number, y: number, n: number, spread: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const s = Math.sqrt(Math.random()) * spread;
      const life = rand(0.9, 1.9);
      this.particles.emit({
        x: x + Math.cos(a) * 0.2, y: h + rand(0, 0.35), z: y + Math.sin(a) * 0.2, vx: Math.cos(a) * s * 3.4, vy: rand(0.4, 2.2), vz: Math.sin(a) * s * 3.4,
        gravity: 3.2, drag: 3.4, life, size: size * rand(0.6, 1.1), grow: size * 0.45, color: FOAM, alpha: 0.95, shape: i % 3 ? SPRITE.soft : SPRITE.puff, spin: rand(-0.5, 0.5),
      });
    }
  }

  /** (sx, sh, sy) is the muzzle in world space, `th` the height hit on the target. */
  shot(kind: ShotKind, sx: number, sh: number, sy: number, tx: number, th: number, ty: number, travel: number): void {
    const a = Math.atan2(ty - sy, tx - sx);
    const d = Math.hypot(tx - sx, ty - sy);
    switch (kind) {
      case 'rifle':
      case 'mg': {
        this.muzzle(sx, sh, sy, a, kind === 'mg' ? 1.15 : 0.9);
        const jx = rand(-0.12, 0.12);
        const jy = rand(-0.12, 0.12);
        this.beams.emit(sx, sh, sy, tx + jx, th, ty + jy, 0.035, Math.max(0.05, d * 0.012), TRACER, 1);
        this.sparks(tx, th, ty, 2, [1.2, 0.8, 0.3], 1.8);
        if (Math.random() < 0.4) this.dust(tx + jx, ty + jy, 1, 0.22);
        break;
      }
      case 'snipe':
        this.muzzle(sx, sh, sy, a, 1.5);
        this.beams.emit(sx, sh, sy, tx, th, ty, 0.055, Math.max(0.16, d * 0.022), [1.5, 1.35, 1.1], 1);
        this.smoke(sx, sh, sy, 0.22, [0.6, 0.58, 0.52]);
        this.sparks(tx, th, ty, 6, [1.6, 1.1, 0.5], 3);
        break;
      case 'mine':
        break;
      case 'lob':
      case 'rocket':
      case 'cannon':
      case 'acid': {
        if (kind === 'acid') {
          for (let i = 0; i < 3; i++)
            this.particles.emit({ x: sx, y: sh, z: sy, vx: Math.cos(a) * 2 + rand(-0.6, 0.6), vy: rand(0, 1.4), vz: Math.sin(a) * 2 + rand(-0.6, 0.6), gravity: 7, life: 0.35, size: 0.09, color: ACID, shape: SPRITE.drop });
        } else this.muzzle(sx, sh, sy, a, kind === 'cannon' ? 2.4 : 1.5);
        if (kind === 'rocket') for (let i = 0; i < 4; i++) this.smoke(sx - Math.cos(a) * 1.5, sh, sy - Math.sin(a) * 1.5, 0.3, [0.62, 0.6, 0.55]);
        if (kind === 'cannon') for (let i = 0; i < 4; i++) this.smoke(sx + Math.cos(a) * 0.3, sh, sy + Math.sin(a) * 0.3, 0.32, [0.42, 0.4, 0.36]);
        const arc = kind === 'lob' ? 1.2 + d * 0.34 : kind === 'acid' ? 0.4 + d * 0.14 : d * 0.04;
        this.projectiles.push({ kind, ax: sx, ay: sh, az: sy, bx: tx, by: th, bz: ty, t: 0, travel: Math.max(0.08, travel), arc, spin: rand(0, 6) });
        break;
      }
      case 'foam':
        if (travel <= 0) break; // a Pop-Up Bot; its burst comes as an impact
        this.foam(sx, sh, sy, 5, 0.25, 0.2);
        for (let i = 0; i < 3; i++) this.smoke(sx, sh, sy, 0.3, [0.6, 0.62, 0.62]);
        this.projectiles.push({ kind, ax: sx, ay: sh, az: sy, bx: tx, by: th, bz: ty, t: 0, travel, arc: 1.6 + d * 0.4, spin: rand(0, 6) });
        break;
      case 'spitUp':
        for (let i = 0; i < 5; i++)
          this.particles.emit({ x: sx, y: sh, z: sy, vx: Math.cos(a) * 1.5 + rand(-0.6, 0.6), vy: rand(1.5, 3), vz: Math.sin(a) * 1.5 + rand(-0.6, 0.6), gravity: 7, life: 0.4, size: 0.1, color: SKY_ACID, shape: SPRITE.drop });
        this.projectiles.push({ kind, ax: sx, ay: sh, az: sy, bx: tx, by: th, bz: ty, t: 0, travel: Math.max(0.1, travel), arc: 0.3, spin: 0 });
        break;
      case 'flak': {
        // Bolt from the emitters, then a ring of sparks where it finds the swarm.
        this.zap(sx, sh, sy, tx, th, ty, FLAK);
        this.beams.emit(sx, sh, sy, tx, th, ty, 0.09, 0.14, FLAK);
        this.ring(tx, th, ty, 1.7, FLAK, 0.3);
        this.particles.emit({ x: tx, y: th, z: ty, life: 0.18, size: 0.9, color: [0.6, 1.5, 1.9], add: 1, shape: SPRITE.star });
        for (let i = 0; i < 3; i++) this.smoke(tx + rand(-0.4, 0.4), th + rand(-0.3, 0.3), ty + rand(-0.4, 0.4), 0.3, [0.3, 0.34, 0.38]);
        break;
      }
      case 'spray':
        for (let i = 0; i < 7; i++) {
          const b = a + rand(-0.24, 0.24);
          const v = rand(0.75, 1.1) * (d + 0.8) * 2.1;
          this.particles.emit({ x: sx, y: sh, z: sy, vx: Math.cos(b) * v, vy: rand(-0.7, 0.5), vz: Math.sin(b) * v, drag: 2.0, life: rand(0.45, 0.75), size: 0.1, grow: rand(0.7, 1.15), color: MIST, alpha: 0.26, shape: SPRITE.puff });
        }
        break;
      case 'zap':
        this.zap(sx, sh, sy, tx, th, ty);
        break;
      case 'bite':
        this.particles.emit({ x: tx, y: th, z: ty, life: 0.14, size: 0.3, grow: 1.2, color: [1.0, 0.9, 0.75], alpha: 0.75, add: 1, shape: SPRITE.star });
        break;
    }
  }

  zap(sx: number, sh: number, sy: number, tx: number, th: number, ty: number, color = ZAP): void {
    for (let s = 0; s < 2; s++) {
      let px = sx;
      let py = sh;
      let pz = sy;
      const n = 6;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const w = i === n ? 0 : 0.32;
        const qx = sx + (tx - sx) * t + rand(-w, w);
        const qy = sh + (th - sh) * t + rand(-w, w) + Math.sin(t * Math.PI) * 0.3;
        const qz = sy + (ty - sy) * t + rand(-w, w);
        this.beams.emit(px, py, pz, qx, qy, qz, s ? 0.05 : 0.1, 0.16 + s * 0.05, color);
        px = qx;
        py = qy;
        pz = qz;
      }
    }
    this.particles.emit({ x: sx, y: sh, z: sy, life: 0.16, size: 1.1, color: [0.5, 0.35, 1.5], add: 1 });
    this.sparks(tx, th, ty, 7, [0.9, 0.8, 1.8], 3);
  }

  impact(kind: ShotKind, x: number, y: number, splash: number): void {
    const h = this.ground(x, y);
    switch (kind) {
      case 'lob':
        this.ring(x, h + 0.3, y, splash * 1.05, [1.6, 1.0, 0.35], 0.28);
        this.particles.emit({ x, y: h + 0.5, z: y, life: 0.16, size: 1.0, color: [1.8, 1.2, 0.5], add: 1, shape: SPRITE.star });
        this.sparks(x, h + 0.3, y, 12, [1.6, 0.9, 0.25], 4.6);
        this.dust(x, y, 8, 0.5, DUST, 2.4);
        this.shatter(x, h + 0.2, y, 4, [[0.7, 0.06, 0.04], [0.8, 0.5, 0.05]], 0.1, 3);
        break;
      case 'mine':
        this.ring(x, h + 0.25, y, splash * 1.5, [1.9, 1.0, 0.35], 0.34);
        this.particles.emit({ x, y: h + 0.4, z: y, life: 0.22, size: 1.7, color: [2, 1.1, 0.4], add: 1, shape: SPRITE.star });
        this.sparks(x, h + 0.2, y, 22, [1.8, 0.9, 0.2], 6.5);
        this.dust(x, y, 14, 0.7, DUST, 3.2);
        this.shatter(x, h + 0.2, y, 10, [[0.28, 0.17, 0.09], [0.7, 0.06, 0.04], [0.35, 0.22, 0.12]], 0.15, 4.4);
        for (let i = 0; i < 4; i++) this.smoke(x + rand(-0.4, 0.4), h + 0.4, y + rand(-0.4, 0.4), 0.6);
        break;
      case 'rocket':
      case 'cannon':
        this.ring(x, h + 0.3, y, splash * 1.35, [1.8, 1.1, 0.4], 0.26);
        this.particles.emit({ x, y: h + 0.5, z: y, life: 0.2, size: 1.3, color: [1.9, 1.0, 0.3], add: 1 });
        this.sparks(x, h + 0.3, y, 14, [1.7, 0.85, 0.2], 5.4);
        this.dust(x, y, 9, 0.6, DUST, 2.6);
        for (let i = 0; i < 3; i++) this.smoke(x + rand(-0.3, 0.3), h + 0.4, y + rand(-0.3, 0.3), 0.5);
        break;
      case 'acid':
        for (let i = 0; i < 9; i++) {
          const a = Math.random() * 6.28;
          this.particles.emit({ x, y: h + 0.3, z: y, vx: Math.cos(a) * rand(0.6, 2), vy: rand(0.8, 2.6), vz: Math.sin(a) * rand(0.6, 2), gravity: 9, life: rand(0.3, 0.55), size: rand(0.06, 0.13), color: ACID, shape: SPRITE.drop });
        }
        this.particles.emit({ x, y: h + 0.25, z: y, life: 0.7, size: 0.35, grow: 0.7, color: [0.5, 0.6, 0.1], alpha: 0.4, shape: SPRITE.puff });
        break;
      case 'zap':
        this.sparks(x, h + 0.4, y, 5, [0.9, 0.8, 1.8], 3);
        break;
      case 'foam':
        this.ring(x, h + 0.25, y, splash * 1.15, [0.7, 0.95, 1.1], 0.32, 0.5);
        this.foam(x, h + 0.2, y, Math.round(10 + splash * 8), splash * 0.9, 0.42);
        this.shatter(x, h + 0.3, y, 5, [[0.75, 0.88, 0.95]], 0.12, 3);
        break;
      case 'spitUp':
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * 6.28;
          this.particles.emit({ x, y: h + 3.4, z: y, vx: Math.cos(a) * rand(0.6, 2.2), vy: rand(-0.4, 1.8), vz: Math.sin(a) * rand(0.6, 2.2), gravity: 8, life: rand(0.35, 0.7), size: rand(0.07, 0.15), color: SKY_ACID, shape: SPRITE.drop });
        }
        this.particles.emit({ x, y: h + 3.4, z: y, life: 0.5, size: 0.4, grow: 1, color: SKY_ACID, alpha: 0.45, shape: SPRITE.puff });
        break;
      default:
        this.dust(x, y, 2, 0.24);
    }
  }

  update(dt: number): void {
    const { m, inst, projectiles, chunks } = this;
    this.caps.begin();
    this.shells.begin();
    this.corks.begin();
    this.globs.begin();
    this.foams.begin();
    this.debris.begin();
    let n = 0;
    for (const p of projectiles) {
      p.t += dt / p.travel;
      if (p.t >= 1) continue;
      projectiles[n++] = p;
      const t = p.t;
      const x = p.ax + (p.bx - p.ax) * t;
      const z = p.az + (p.bz - p.az) * t;
      const y = p.ay + (p.by - p.ay) * t + Math.sin(t * Math.PI) * p.arc;
      const face = Math.atan2(p.bz - p.az, p.bx - p.ax);
      const slope = Math.atan2(p.by - p.ay + Math.cos(t * Math.PI) * Math.PI * p.arc, Math.hypot(p.bx - p.ax, p.bz - p.az));
      inst.reset();
      if (p.kind === 'lob') {
        this.caps.push(composeMatrix(m, x, y, z, face, p.spin + t * 16, 0, 1.25), inst);
        if (Math.random() < dt * 34) this.particles.emit({ x, y, z, life: 0.4, size: 0.1, grow: 0.3, color: [0.6, 0.57, 0.5], alpha: 0.32, shape: SPRITE.puff });
      } else if (p.kind === 'rocket') {
        this.corks.push(composeMatrix(m, x, y, z, face, slope, p.spin + t * 9, 1.25), inst);
        this.particles.emit({ x, y, z, life: 0.5, size: 0.14, grow: 0.5, color: [0.72, 0.7, 0.64], alpha: 0.4, shape: SPRITE.puff });
      } else if (p.kind === 'cannon') {
        this.shells.push(composeMatrix(m, x, y, z, face, slope, 0, 1.2), inst);
        this.particles.emit({ x, y, z, life: 0.22, size: 0.12, grow: 0.3, color: [0.8, 0.7, 0.55], alpha: 0.4, shape: SPRITE.puff });
      } else if (p.kind === 'foam') {
        this.foams.push(composeMatrix(m, x, y, z, face, p.spin + t * 7, 0, 1.25), inst);
        if (Math.random() < dt * 40) this.particles.emit({ x, y, z, life: 0.6, size: 0.12, grow: 0.25, color: FOAM, alpha: 0.7, shape: SPRITE.puff });
      } else {
        const sky = p.kind === 'spitUp';
        if (sky) inst.flash = 0.25;
        this.globs.push(composeMatrix(m, x, y, z, face, slope, 0, sky ? 1.35 : 1.1), inst);
        if (Math.random() < dt * (sky ? 60 : 26)) this.particles.emit({ x, y, z, vy: -0.4, gravity: 5, life: 0.35, size: sky ? 0.11 : 0.06, color: sky ? SKY_ACID : ACID, shape: SPRITE.drop });
      }
    }
    projectiles.length = n;
    n = 0;
    for (const c of chunks) {
      c.life -= dt;
      if (c.life <= 0) continue;
      chunks[n++] = c;
      c.vy -= 11 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const rest = c.floor + c.size * 0.3;
      if (c.y < rest) {
        c.y = rest;
        c.vy = Math.abs(c.vy) > 1 ? -c.vy * 0.35 : 0;
        c.vx *= 0.6;
        c.vz *= 0.6;
        c.sx *= 0.5;
        c.sy *= 0.5;
      }
      c.rx += c.sx * dt;
      c.ry += c.sy * dt;
      inst.reset();
      inst.r = c.color[0];
      inst.g = c.color[1];
      inst.b = c.color[2];
      inst.opacity = Math.min(1, c.life * 2.2);
      this.debris.push(composeMatrix(m, c.x, c.y, c.z, c.ry, c.rx, 0, c.size), inst);
    }
    chunks.length = n;
    this.caps.end();
    this.shells.end();
    this.corks.end();
    this.globs.end();
    this.foams.end();
    this.debris.end();
    this.particles.update(dt);
    this.beams.update(dt);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.particles.dispose();
    this.beams.dispose();
    for (const b of [this.caps, this.shells, this.corks, this.globs, this.foams, this.debris]) b.dispose();
  }
}
