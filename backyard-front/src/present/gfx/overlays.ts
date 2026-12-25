import * as THREE from 'three';
import { HEIGHT_PARS, type HeightUniforms } from './terrain';

type Rgb = readonly [number, number, number];

/** Shapes understood by the ground decal shader. */
export const DECAL = {
  ring: 0,
  blob: 1,
  dashed: 2,
  capture: 3,
  tile: 4,
  chevrons: 5,
  cross: 6,
  pulse: 7,
  line: 8,
  corners: 9,
  /** Slanted stripes across a whole lane; p = distance along it, width = how fast they run. */
  lane: 10,
} as const;

/** sRGB colours for orders and ownership, shared by decals and the minimap. */
export const OVERLAY = {
  move: [0.55, 0.92, 0.3] as Rgb,
  attack: [0.98, 0.27, 0.17] as Rgb,
  gather: [0.98, 0.78, 0.2] as Rgb,
  build: [0.36, 0.72, 0.98] as Rgb,
  select: [0.78, 0.98, 0.42] as Rgb,
  ally: [0.98, 0.84, 0.5] as Rgb,
  neutral: [0.92, 0.92, 0.84] as Rgb,
  objective: [1.0, 0.72, 0.18] as Rgb,
  ants: [0.93, 0.25, 0.16] as Rgb,
  /** The Queen's influence. */
  royal: [0.78, 0.36, 0.98] as Rgb,
  sticker: [1.0, 0.84, 0.28] as Rgb,
  soil: [0.98, 0.5, 0.16] as Rgb,
  spores: [0.55, 0.95, 0.42] as Rgb,
};

/**
 * Ground marks that hug the terrain. They are drawn after the ground but
 * before every model, with depth testing off: always visible on grass, never
 * painted over a soldier.
 */
class DecalLayer {
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly arrays: Float32Array[] = [];
  private readonly attrs: THREE.InstancedBufferAttribute[] = [];
  count = 0;

  constructor(material: THREE.ShaderMaterial, segments: number, private readonly capacity: number) {
    const plane = new THREE.PlaneGeometry(2, 2, segments, segments);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute('position', plane.getAttribute('position'));
    this.geometry.setIndex(plane.index);
    for (const n of ['aA', 'aB', 'aC']) {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      at.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(n, at);
      this.attrs.push(at);
      this.arrays.push(at.array as Float32Array);
    }
    this.geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  push(x: number, y: number, sx: number, sy: number, rot: number, kind: number, p: number, q: number, c: Rgb, a: number): void {
    if (this.count >= this.capacity) return;
    const o = this.count++ * 4;
    const [A, B, C] = this.arrays;
    A[o] = x;
    A[o + 1] = y;
    A[o + 2] = sx;
    A[o + 3] = sy;
    B[o] = rot;
    B[o + 1] = kind;
    B[o + 2] = p;
    B[o + 3] = q;
    C[o] = c[0];
    C[o + 1] = c[1];
    C[o + 2] = c[2];
    C[o + 3] = a;
  }

  end(): void {
    const n = this.count;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n)
      for (const at of this.attrs) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, n * 4);
        at.needsUpdate = true;
      }
    this.count = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
  }
}

/** Screen-sized bars and glyphs floating over units. */
const GLYPHS = ['help', 'idle', 'glue', 'hidden', 'cover', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'dig', 'home', 'sleep', 'wake'] as const;
export type Glyph = (typeof GLYPHS)[number];

function glyphAtlas(): THREE.CanvasTexture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S * GLYPHS.length;
  c.height = S;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  GLYPHS.forEach((name, i) => {
    g.save();
    g.translate(i * S + S / 2, S / 2);
    const disc = (fill: string, ring: string) => {
      g.fillStyle = ring;
      g.beginPath();
      g.arc(0, 0, 29, 0, 7);
      g.fill();
      g.fillStyle = fill;
      g.beginPath();
      g.arc(0, 0, 24, 0, 7);
      g.fill();
    };
    g.lineCap = g.lineJoin = 'round';
    if (name === 'help') {
      disc('#e8641b', '#fff4d8');
      g.fillStyle = '#fff4d8';
      g.font = '700 40px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText('!', 0, 3);
    } else if (name === 'idle') {
      disc('#f2b92e', '#23261d');
      g.fillStyle = '#23261d';
      g.font = '700 30px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText('Zz', 0, 3);
    } else if (name === 'sleep') {
      disc('#31486e', '#a9bfe6');
      g.fillStyle = '#e4edff';
      g.font = '700 32px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText('Zz', 0, 3);
    } else if (name === 'wake') {
      disc('#c3271a', '#fff4d8');
      g.fillStyle = '#fff4d8';
      g.font = '700 46px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText('!', 0, 3);
    } else if (name === 'glue') {
      disc('#6fae3a', '#f1e9d2');
      g.fillStyle = '#f1e9d2';
      g.fillRect(-5, -15, 10, 30);
      g.fillRect(-15, -5, 30, 10);
    } else if (name === 'hidden') {
      disc('#2b3a18', '#a9c46c');
      g.strokeStyle = '#dfe9bf';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(0, 0, 15, 9, 0, 0, 7);
      g.moveTo(-15, 14);
      g.lineTo(15, -14);
      g.stroke();
    } else if (name === 'cover') {
      disc('#3f8fc4', '#f1e9d2');
      g.fillStyle = '#f1e9d2';
      g.beginPath();
      g.moveTo(0, -16);
      g.lineTo(14, -10);
      g.quadraticCurveTo(14, 8, 0, 17);
      g.quadraticCurveTo(-14, 8, -14, -10);
      g.fill();
    } else if (name === 'dig') {
      disc('#c2491c', '#fff4d8');
      g.fillStyle = '#fff4d8';
      g.beginPath();
      g.moveTo(-17, 13);
      g.lineTo(-8, -4);
      g.lineTo(-2, 4);
      g.lineTo(5, -10);
      g.lineTo(17, 13);
      g.fill();
      for (const [x, y] of [[-10, -13], [0, -17], [12, -15]]) g.fillRect(x - 2.5, y - 2.5, 5, 5);
    } else if (name === 'home') {
      disc('#b8321f', '#fff4d8');
      g.fillStyle = '#fff4d8';
      g.beginPath();
      g.moveTo(-16, 0);
      g.lineTo(-2, -14);
      g.lineTo(-2, -6);
      g.lineTo(15, -6);
      g.lineTo(15, 6);
      g.lineTo(-2, 6);
      g.lineTo(-2, 14);
      g.fill();
    } else {
      g.fillStyle = 'rgba(29,36,20,0.92)';
      g.beginPath();
      g.roundRect(-22, -26, 44, 52, 9);
      g.fill();
      g.fillStyle = '#dfe9bf';
      g.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText(name, 0, 3);
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

const MAX_TAGS = 500;

class TagLayer {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly atlas = glyphAtlas();
  private readonly arrays: Float32Array[] = [];
  private readonly attrs: THREE.InstancedBufferAttribute[] = [];
  private count = 0;
  readonly screen = new THREE.Vector2(1, 1);

  constructor() {
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const n of ['aA', 'aB', 'aC']) {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX_TAGS * 4), 4);
      at.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(n, at);
      this.attrs.push(at);
      this.arrays.push(at.array as Float32Array);
    }
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: this.atlas }, uScreen: { value: this.screen } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
        uniform vec2 uScreen;
        varying vec2 vUv; varying vec4 vB; varying vec4 vC; varying vec2 vPx;
        void main() {
          vUv = position.xy; vB = aB; vC = aC;
          vPx = aB.x > 0.5 ? vec2( aA.w ) : vec2( aA.w, aC.w );
          vec4 p = projectionMatrix * viewMatrix * vec4( aA.xyz, 1.0 );
          vec2 off = position.xy * vPx * 0.5 + vec2( aB.z, aB.w );
          p.xy += off * 2.0 / uScreen * p.w;
          gl_Position = p;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas;
        varying vec2 vUv; varying vec4 vB; varying vec4 vC; varying vec2 vPx;
        void main() {
          if ( vB.x > 0.5 ) {
            vec2 uv = vec2( ( vB.y + vUv.x * 0.5 + 0.5 ) / ${GLYPHS.length}.0, vUv.y * 0.5 + 0.5 );
            vec4 t = texture2D( uAtlas, uv );
            gl_FragColor = t; if ( t.a < 0.05 ) discard;
            return;
          }
          vec2 px = ( vUv * 0.5 + 0.5 ) * vPx;
          vec2 e = min( px, vPx - px );
          float edge = min( e.x, e.y );
          if ( e.x + e.y < 1.6 ) discard;
          float f = px.x / vPx.x;
          float notch = step( 0.12, fract( f * 5.0 - 0.06 ) );
          vec3 bar = vC.rgb * ( 0.82 + 0.3 * vUv.y );
          vec3 c = f < vB.y ? mix( bar * 0.72, bar, notch ) : vec3( 0.1, 0.11, 0.08 );
          c = edge < 1.3 ? vec3( 0.07, 0.085, 0.05 ) : c;
          gl_FragColor = vec4( c, 0.95 );
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  private write(x: number, h: number, y: number, w: number, kind: number, v: number, ox: number, oy: number, c: Rgb, height: number): void {
    if (this.count >= MAX_TAGS) return;
    const o = this.count++ * 4;
    const [A, B, C] = this.arrays;
    A[o] = x;
    A[o + 1] = h;
    A[o + 2] = y;
    A[o + 3] = w;
    B[o] = kind;
    B[o + 1] = v;
    B[o + 2] = ox;
    B[o + 3] = oy;
    C[o] = c[0];
    C[o + 1] = c[1];
    C[o + 2] = c[2];
    C[o + 3] = height;
  }

  bar(x: number, h: number, y: number, width: number, fraction: number, c: Rgb, height = 6, oy = 0): void {
    this.write(x, h, y, width, 0, fraction, 0, oy, c, height);
  }

  glyph(x: number, h: number, y: number, size: number, g: Glyph, ox = 0, oy = 0): void {
    this.write(x, h, y, size, 1, GLYPHS.indexOf(g), ox, oy, OVERLAY.neutral, size);
  }

  end(): void {
    const n = this.count;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n)
      for (const at of this.attrs) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, n * 4);
        at.needsUpdate = true;
      }
    this.count = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.atlas.dispose();
  }
}

const BEACONS = 10;

/** Soft vertical light columns over objective markers. */
class BeaconLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly m = new THREE.Matrix4();
  private count = 0;
  readonly time = { value: 0 };

  constructor() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
    g.translate(0, 0.5, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: this.time },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uTime;
        void main() {
          float a = pow( 1.0 - vUv.y, 1.8 ) * 0.3;
          a *= 0.75 + 0.25 * sin( vUv.y * 16.0 - uTime * 4.0 );
          gl_FragColor = vec4( vec3( 1.0, 0.68, 0.16 ) * a, a );
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, this.material, BEACONS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }

  push(x: number, h: number, y: number, r: number, height: number): void {
    if (this.count >= BEACONS) return;
    this.m.makeScale(r, height, r).setPosition(x, h, y);
    this.mesh.setMatrixAt(this.count++, this.m);
  }

  end(): void {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.count = 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.material.dispose();
  }
}

export class Overlays {
  readonly group = new THREE.Group();
  readonly tags = new TagLayer();
  readonly beacons = new BeaconLayer();
  private readonly small: DecalLayer;
  private readonly large: DecalLayer;
  private readonly material: THREE.ShaderMaterial;
  private readonly time = { value: 0 };

  constructor(heights: HeightUniforms) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...heights, uTime: this.time },
      // Listed as opaque so it sorts between ground and models.
      transparent: false,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
        varying vec2 vUv; varying vec4 vC; varying vec4 vB; varying vec2 vSize;
        ${HEIGHT_PARS}
        void main() {
          vUv = position.xy; vB = aB; vC = aC; vSize = aA.zw;
          float c = cos( aB.x ), s = sin( aB.x );
          vec2 q = position.xy * aA.zw;
          vec2 w = aA.xy + vec2( q.x * c - q.y * s, q.x * s + q.y * c );
          gl_Position = projectionMatrix * viewMatrix * vec4( w.x, bfGround( w ) + 0.05, w.y, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv; varying vec4 vC; varying vec4 vB; varying vec2 vSize;
        float band( float d, float w, float aa ) { return smoothstep( w + aa, w - aa, abs( d ) ); }
        void main() {
          int k = int( vB.y + 0.5 );
          float r = length( vUv ); float R = r * vSize.x;
          float aa = fwidth( R ) * 0.9; float a = 0.0; vec3 c = vC.rgb;
          float ang = atan( vUv.y, vUv.x );
          float line = max( vB.w, fwidth( R ) * 0.85 );
          if ( k == 0 ) { a = band( R - vSize.x + line * 1.6, line, aa ) + 0.12 * step( r, 0.93 ); }
          else if ( k == 1 ) { a = pow( max( 0.0, 1.0 - r ), 1.1 ); }
          else if ( k == 2 ) { a = band( R - vSize.x + line * 1.6, line, aa ) * smoothstep( 0.42, 0.5, abs( fract( ( ang / 6.28318 ) * vB.z + uTime * 0.12 ) - 0.5 ) * 2.0 ); }
          else if ( k == 3 ) {
            float ring = band( R - vSize.x + line * 1.5, line, aa );
            float inner = band( R - vSize.x + line * 5.0, line * 1.15, aa );
            float f = fract( ( ang + 1.5708 ) / 6.28318 );
            float on = step( f, abs( vB.z ) );
            a = ring * 0.8 + inner * mix( 0.16, 0.9, on ) + 0.05 * step( r, 1.0 );
            c = mix( c, vec3( 1.0 ), inner * on * 0.35 );
          }
          else if ( k == 4 ) {
            vec2 e = ( 1.0 - abs( vUv ) ) * vSize; float m = min( e.x, e.y );
            a = 0.3 + 0.55 * smoothstep( 0.1, 0.04, m ); a *= smoothstep( 0.0, 0.03, m );
          }
          else if ( k == 5 ) {
            // Four solid arrowheads closing in on the spot; z = progress 0..1.
            float t = vB.z; vec2 p = abs( vUv ); if ( p.y > p.x ) p = p.yx;
            float d = p.x - mix( 0.52, 0.14, t ); float e = fwidth( d ) + 0.01;
            float w = d * 0.8 - p.y;
            a = smoothstep( - e, e, w ) * smoothstep( 0.4 + e, 0.4 - e, d ) * ( 1.0 - t * t * t );
          }
          else if ( k == 6 ) {
            // Bold X with a dark rim, readable on any ground.
            vec2 p = abs( vUv ); float d = abs( p.x - p.y ); float m = max( p.x, p.y );
            float body = smoothstep( 0.27, 0.23, d ) * smoothstep( 0.78, 0.74, m );
            a = smoothstep( 0.42, 0.38, d ) * smoothstep( 0.9, 0.86, m ) * ( 1.0 - vB.z * vB.z * vB.z );
            c = mix( vec3( 0.12, 0.02, 0.01 ), c, body );
          }
          else if ( k == 7 ) {
            float t = fract( uTime * 0.55 + vB.z );
            a = band( r - t, 0.035, 0.02 ) * ( 1.0 - t ) + band( R - vSize.x * 0.42, line, aa ) * 0.9;
          }
          else if ( k == 8 ) {
            float d = fract( ( vUv.x * vSize.x ) * 1.1 - uTime * 1.4 );
            a = smoothstep( 1.0, 0.6, abs( vUv.y ) ) * smoothstep( 0.0, 0.08, d ) * smoothstep( 0.62, 0.54, d );
          }
          else if ( k == 10 ) {
            float along = vB.z + vUv.x * vSize.x; float across = vUv.y * vSize.y;
            float d = ( along + abs( across ) * 0.8 ) * 0.2 - uTime * vB.w * 0.35;
            float f = fract( d ); float w = fwidth( d ) + 0.004;
            float bars = smoothstep( 0.0, w * 1.5, f ) * smoothstep( 0.42, 0.42 - w * 1.5, f );
            float rim = smoothstep( 0.34, 0.26, abs( abs( across ) - vSize.y + 0.34 ) );
            a = max( bars * 0.42, rim );
          }
          else {
            vec2 e = ( 1.0 - abs( vUv ) ) * vSize; float m = min( e.x, e.y ); float l = max( e.x, e.y );
            float w = max( 0.075, fwidth( m ) );
            a = smoothstep( w + 0.02, w - 0.01, m ) * step( l, min( 0.9, vSize.x * 0.55 ) );
          }
          a *= vC.a;
          if ( a < 0.01 ) discard;
          gl_FragColor = vec4( c, min( a, 1.0 ) );
        }`,
    });
    this.small = new DecalLayer(this.material, 3, 700);
    this.large = new DecalLayer(this.material, 22, 60);
    this.group.add(this.small.mesh, this.large.mesh, this.tags.mesh, this.beacons.mesh);
  }

  /** All sizes are half extents in tiles; `width` is the line half width. */
  decal(kind: number, x: number, y: number, size: number, c: Rgb, alpha = 1, p = 0, width = 0.045, rot = 0, sizeY = size): void {
    (Math.max(size, sizeY) > 1.6 ? this.large : this.small).push(x, y, size, sizeY, rot, kind, p, width, c, alpha);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Rgb, alpha = 0.8): void {
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 0.2) return;
    this.decal(DECAL.line, (x0 + x1) / 2, (y0 + y1) / 2, l / 2, c, alpha, 0, 0.05, Math.atan2(y1 - y0, x1 - x0), 0.07);
  }

  end(dt: number, width: number, height: number): void {
    this.time.value += dt;
    this.beacons.time.value += dt;
    this.tags.screen.set(width, height);
    this.small.end();
    this.large.end();
    this.tags.end();
    this.beacons.end();
  }

  dispose(): void {
    this.group.removeFromParent();
    this.small.dispose();
    this.large.dispose();
    this.material.dispose();
    this.tags.dispose();
    this.beacons.dispose();
  }
}
