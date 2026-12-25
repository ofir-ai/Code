import * as THREE from 'three';
import { SURFACES } from '../../shared/terrain';
import { valueNoise } from '../../shared/rng';
import { MARGIN, scatterHash, type TerrainView } from './terrain';
import { NOISE_PARS, WORLD_PARS, type WorldUniforms } from './world';

const CHUNK = 12;
/** Grass is also grown this far past the map edge. */
const REACH = 12;

interface Chunk {
  mesh: THREE.Mesh;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function tuft(blades: number, segments: number, spread: number, seed: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const blade: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < blades; b++) {
    const angle = scatterHash(b, seed, 1) * Math.PI * 2;
    const off = Math.sqrt(scatterHash(b, seed, 2)) * spread;
    const lean = 0.15 + scatterHash(b, seed, 3) * 0.55;
    const h = 0.65 + scatterHash(b, seed, 4) * 0.5;
    const base = pos.length / 3;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const w = Math.pow(1 - t, 0.7);
      if (s === segments) {
        pos.push(0, 1, off);
        blade.push(angle, lean, h, 0);
      } else {
        pos.push(-w, t, off, w, t, off);
        blade.push(angle, lean, h, 0, angle, lean, h, 0);
      }
    }
    for (let s = 0; s < segments; s++) {
      const a = base + s * 2;
      if (s === segments - 1) idx.push(a, a + 1, a + 2);
      else idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4));
  g.setIndex(idx);
  return g;
}

/**
 * Instanced grass: short on the lawn, shoulder-high in tall grass. A small
 * mask texture clears it under buildings and presses it down around units.
 */
export class GrassView {
  readonly group = new THREE.Group();
  private readonly chunks: Chunk[] = [];
  private readonly maskData: Uint8Array;
  private readonly mask: THREE.DataTexture;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly shapes: THREE.BufferGeometry[] = [];
  private readonly width: number;
  private readonly height: number;
  private cleared = new Set<number>();
  private mown: Uint8Array | null = null;
  private mownVersion = 0;
  private crushed: number[] = [];
  private dirty = true;

  constructor(private readonly terrain: TerrainView, world: WorldUniforms, quality: 'low' | 'high') {
    const { grid } = terrain;
    this.width = grid.width;
    this.height = grid.height;
    this.maskData = new Uint8Array(grid.width * grid.height * 2);
    for (let i = 0; i < this.maskData.length; i += 2) this.maskData[i] = 255;
    this.mask = new THREE.DataTexture(this.maskData, grid.width, grid.height, THREE.RGFormat);
    this.mask.minFilter = this.mask.magFilter = THREE.NearestFilter;
    this.mask.unpackAlignment = 1;
    this.material = this.buildMaterial(world);
    const lawn = tuft(8, 2, 0.42, 1);
    const tall = tuft(6, 4, 0.4, 2);
    this.shapes.push(lawn, tall);
    for (let y = -REACH; y < grid.height + REACH; y += CHUNK)
      for (let x = -REACH; x < grid.width + REACH; x += CHUNK) {
        this.addChunk(x, y, 'lawn', lawn, quality);
        this.addChunk(x, y, 'tall', tall, quality);
      }
  }

  private addChunk(x0: number, y0: number, kind: 'lawn' | 'tall', shape: THREE.BufferGeometry, quality: 'low' | 'high'): void {
    const { grid, surface, cols } = this.terrain;
    const a: number[] = [];
    const b: number[] = [];
    let low = Infinity;
    let high = -Infinity;
    const info = this.terrain.heights;
    const ev = (info.uHeights.value.image as { data: Float32Array }).data;
    const hc = info.uHeightInfo.value.x;
    for (let j = y0; j < y0 + CHUNK; j++)
      for (let i = x0; i < x0 + CHUNK; i++) {
        const s = SURFACES[surface[(j + MARGIN) * cols + i + MARGIN]];
        let n = 0;
        if (kind === 'tall') n = s === 'tallgrass' ? (quality === 'high' ? 5 : 3) : 0;
        else if (quality === 'low') n = 0;
        else if (s === 'lawn') n = 4;
        else if (s === 'moss') n = 1;
        else if (s === 'dirt' || s === 'mulch') n = scatterHash(i, j, 40) < 0.05 ? 1 : 0;
        else if (s === 'patio' || s === 'stone') n = scatterHash(i, j, 41) < 0.03 ? 1 : 0;
        if (!n) continue;
        const inside = i >= 0 && j >= 0 && i < grid.width && j < grid.height;
        if (inside && grid.blocked[j * grid.width + i] && i > 0 && j > 0 && i < grid.width - 1 && j < grid.height - 1) n = Math.min(n, kind === 'tall' ? 0 : 2);
        const patch = valueNoise(i * 0.22 + 9, j * 0.22 + 9, 77);
        for (let k = 0; k < n; k++) {
          const x = i + (n === 4 ? (k % 2) * 0.5 + 0.02 + scatterHash(i, j, k * 5) * 0.46 : scatterHash(i, j, k * 5));
          const y = j + (n === 4 ? (k >> 1) * 0.5 + 0.02 + scatterHash(i, j, k * 5 + 1) * 0.46 : scatterHash(i, j, k * 5 + 1));
          const r = scatterHash(i, j, k * 5 + 2);
          const h = kind === 'tall' ? 1.35 + r * 0.75 : s === 'lawn' ? 0.24 + patch * 0.2 + r * 0.12 : 0.3 + r * 0.18;
          const e = ev[(j + MARGIN) * hc + i + MARGIN];
          low = Math.min(low, e);
          high = Math.max(high, e);
          a.push(x, y, scatterHash(i, j, k * 5 + 3) * 6.283, r);
          b.push(h, kind === 'tall' ? 0.055 : 0.03, patch, kind === 'tall' ? 1 : 0);
        }
      }
    if (!a.length) return;
    const g = new THREE.InstancedBufferGeometry();
    for (const name of Object.keys(shape.attributes)) g.setAttribute(name, shape.getAttribute(name));
    g.setIndex(shape.index);
    g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    g.instanceCount = a.length / 4;
    const mesh = new THREE.Mesh(g, this.material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    this.group.add(mesh);
    this.chunks.push({ mesh, x0: x0 - 1, y0: y0 - 1, x1: x0 + CHUNK + 1, y1: y0 + CHUNK + 1 });
  }

  private buildMaterial(world: WorldUniforms): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, world, this.terrain.heights, { uMask: { value: this.mask } });
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          attribute vec4 aBlade; attribute vec4 aPlace; attribute vec4 aLook;
          varying vec3 vWorldP; varying vec3 vTone;
          uniform float uTime; uniform vec4 uMap; uniform sampler2D uMask;
          ${this.heightPars()}
          ${NOISE_PARS}`,
        )
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          float t = position.y;
          vec2 root = aPlace.xy;
          float ang = aPlace.z + aBlade.x;
          vec2 dir = vec2( cos( ang ), sin( ang ) );
          root += vec2( dir.y, dir.x ) * position.z;
          vec2 keep = vec2( 1.0, 0.0 );
          ivec2 cell = ivec2( floor( root ) );
          if ( cell.x >= 0 && cell.y >= 0 && root.x < uMap.x && root.y < uMap.y ) keep = texelFetch( uMask, cell, 0 ).rg;
          float cut = step( 0.1, keep.x ) * step( keep.x, 0.6 );
          // Cut grass is all one height, whatever stood there before.
          float h = mix( aLook.x * aBlade.z * keep.x, 0.13, cut ) * ( 1.0 - 0.68 * keep.y );
          float lean = ( aBlade.y + keep.y * 0.9 ) * h;
          float gust = bfNoise( root * 0.16 + vec2( uTime * 0.42, uTime * 0.2 ) );
          float sway = ( sin( uTime * 1.9 + root.x * 1.3 + root.y * 0.9 + aPlace.w * 6.0 ) * 0.045 + ( gust - 0.4 ) * 0.2 ) * h;
          vec3 transformed;
          transformed.xz = root + dir * lean * t * t + vec2( 0.86, 0.5 ) * sway * t * t + vec2( - dir.y, dir.x ) * position.x * aLook.y * step( 0.02, h );
          transformed.y = bfGround( root ) + h * t * ( 1.0 - 0.18 * t * aBlade.y ) - 0.015;
          vWorldP = transformed;
          float macro = bfNoise( root * 0.13 + 3.0 ) * 0.62 + bfNoise( root * 0.47 + 11.0 ) * 0.38;
          vec3 tip = mix( vec3( 0.062, 0.125, 0.026 ), vec3( 0.15, 0.225, 0.042 ), macro * 0.75 + aPlace.w * 0.35 );
          tip = mix( tip, mix( vec3( 0.17, 0.24, 0.05 ), vec3( 0.36, 0.33, 0.11 ), smoothstep( 0.5, 1.0, aPlace.w ) ), aLook.w * 0.75 );
          tip = mix( tip, vec3( 0.2, 0.3, 0.075 ) * ( 0.85 + 0.3 * aPlace.w ), cut * 0.75 );
          vec3 low = mix( vec3( 0.02, 0.043, 0.01 ), vec3( 0.018, 0.034, 0.01 ), aLook.w );
          vTone = mix( low, tip, pow( t, mix( 0.8, 1.25, aLook.w ) ) );`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWorldP; varying vec3 vTone;\n${WORLD_PARS}`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
        .replace(
          '#include <opaque_fragment>',
          `outgoingLight += diffuseColor.rgb * bfLamp( vWorldP, vec3( 0.0, 1.0, 0.0 ) );
          #include <opaque_fragment>
          gl_FragColor.rgb = bfFinish( gl_FragColor.rgb, vWorldP, 0.0 );`,
        );
    };
    m.customProgramCacheKey = () => 'grass';
    return m;
  }

  private heightPars(): string {
    return /* glsl */ `
    uniform sampler2D uHeights; uniform vec4 uHeightInfo;
    float bfGround( vec2 p ) {
      vec2 q = clamp( p + uHeightInfo.z, vec2( 0.0 ), uHeightInfo.xy - 1.001 );
      ivec2 i = ivec2( floor( q ) ); vec2 f = q - vec2( i );
      return mix( mix( texelFetch( uHeights, i, 0 ).r, texelFetch( uHeights, i + ivec2( 1, 0 ), 0 ).r, f.x ), mix( texelFetch( uHeights, i + ivec2( 0, 1 ), 0 ).r, texelFetch( uHeights, i + ivec2( 1, 1 ), 0 ).r, f.x ), f.y );
    }`;
  }

  /** Tiles that must stay bare (building footprints, resource piles). */
  setCleared(tiles: Set<number>): void {
    if (tiles.size === this.cleared.size && [...tiles].every((t) => this.cleared.has(t))) return;
    for (const t of this.cleared) this.maskData[t * 2] = this.length(t);
    for (const t of tiles) this.maskData[t * 2] = 0;
    this.cleared = tiles;
    this.dirty = true;
  }

  /** Grass length a tile grows back to: stubble where the mower has been. */
  private length(tile: number): number {
    return this.mown?.[tile] ? 70 : 255;
  }

  setMown(mown: Uint8Array, version: number): void {
    if (version === this.mownVersion) return;
    this.mown = mown;
    this.mownVersion = version;
    for (let t = 0; t < mown.length; t++) if (mown[t] && !this.cleared.has(t)) this.maskData[t * 2] = 70;
    this.dirty = true;
  }

  beginCrush(): void {
    for (const k of this.crushed) this.maskData[k] = 0;
    if (this.crushed.length) this.dirty = true;
    this.crushed.length = 0;
  }

  /** Press the grass down around a unit so it stays readable. */
  crush(x: number, y: number): void {
    const { width, height } = this;
    for (let j = Math.floor(y - 0.7); j <= Math.floor(y + 0.9); j++)
      for (let i = Math.floor(x - 0.7); i <= Math.floor(x + 0.7); i++) {
        if (i < 0 || j < 0 || i >= width || j >= height) continue;
        const k = (j * width + i) * 2 + 1;
        const v = Math.max(0, 255 * (1.25 - Math.hypot(i + 0.5 - x, j + 0.5 - y) * 0.7));
        if (v > this.maskData[k]) {
          if (!this.maskData[k]) this.crushed.push(k);
          this.maskData[k] = Math.min(255, v);
          this.dirty = true;
        }
      }
  }

  update(x0: number, y0: number, x1: number, y1: number): void {
    for (const c of this.chunks) c.mesh.visible = c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1;
    if (this.dirty) {
      this.mask.needsUpdate = true;
      this.dirty = false;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const c of this.chunks) c.mesh.geometry.dispose();
    for (const s of this.shapes) s.dispose();
    this.material.dispose();
    this.mask.dispose();
  }
}
