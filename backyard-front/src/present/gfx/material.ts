import * as THREE from 'three';
import type { Model } from './geo';
import { NOISE_PARS, WORLD_PARS, type WorldUniforms } from './world';

/**
 * The one lit material used by units, buildings, props and debris, plus the
 * instanced batch that feeds it. All animation happens in the vertex shader
 * from 16 per-instance floats, so a unit type costs one draw call.
 */

const RIG_PARS = /* glsl */ `
attribute vec4 iA; // tint rgb, hit flash
attribute vec4 iB; // walk phase, walk amount, action 0..1, cargo kind
attribute vec4 iC; // aim (relative yaw), melt, build progress, damage
attribute vec4 iD; // opacity, lamp, spin angle, seed
uniform float uModelHeight;
#ifdef BF_RIGGED
attribute vec4 aRig;
attribute vec3 aPivot;
#endif

vec3 bfRotX( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x, p.y * c - p.z * s, p.y * s + p.z * c ); }
vec3 bfRotY( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c ); }
vec3 bfRotZ( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x * c - p.y * s, p.x * s + p.y * c, p.z ); }

void bfRig( inout vec3 p, inout vec3 n, float time ) {
#ifdef BF_RIGGED
  int mode = int( aRig.x + 0.5 );
  if ( mode > 0 ) {
    vec3 q = p - aPivot;
    float ph = aRig.y; float amp = aRig.z; float ex = aRig.w;
    if ( mode == 1 ) {
      float a = sin( iB.x + ph ) * amp * iB.y;
      q = bfRotZ( q, a ); n = bfRotZ( n, a );
      q.y += max( 0.0, cos( iB.x + ph ) ) * 0.05 * iB.y;
    } else if ( mode == 2 ) {
      q.x -= amp * iB.z;
      float a = ex * iB.z; q = bfRotZ( q, a ); n = bfRotZ( n, a );
    } else if ( mode == 3 ) {
      float a = - amp * iB.z + ph;
      q = bfRotZ( q, a ); n = bfRotZ( n, a );
    } else if ( mode == 4 ) {
      q = bfRotY( q, - iC.x ); n = bfRotY( n, - iC.x );
    } else if ( mode == 5 ) {
      q.x -= amp * iB.z;
      q = bfRotY( q, - iC.x ); n = bfRotY( n, - iC.x );
    } else if ( mode == 6 ) {
      float a = iD.z * amp + ph;
      if ( ex < 0.5 ) { q = bfRotX( q, a ); n = bfRotX( n, a ); }
      else if ( ex < 1.5 ) { q = bfRotY( q, a ); n = bfRotY( n, a ); }
      else { q = bfRotZ( q, a ); n = bfRotZ( n, a ); }
    } else if ( mode == 7 ) {
      float side = sign( aPivot.z );
      float swing = sin( iB.x + ph ) * amp * iB.y + sin( time * 1.7 + ph * 2.0 + iD.w * 9.0 ) * 0.03;
      float lift = max( 0.0, cos( iB.x + ph ) ) * ex * iB.y;
      q = bfRotY( q, swing * side ); n = bfRotY( n, swing * side );
      q = bfRotX( q, - lift * side ); n = bfRotX( n, - lift * side );
    } else if ( mode == 8 ) {
      float a = amp * ( iB.z + 0.12 * sin( time * 3.0 + iD.w * 20.0 ) );
      q = bfRotY( q, a ); n = bfRotY( n, a );
    } else if ( mode == 9 ) {
      float a = sin( time * 4.3 + ph + iD.w * 13.0 ) * amp;
      q = bfRotY( q, a ); n = bfRotY( n, a );
      q = bfRotZ( q, a * 0.7 );
    } else if ( mode == 10 ) {
      if ( abs( iB.w - ex ) > 0.5 ) q *= 0.0;
    } else if ( mode == 11 ) {
      q *= 1.0 + amp * iB.z + 0.02 * sin( time * 2.0 + iD.w * 11.0 );
    } else if ( mode == 12 ) {
      float d = length( q.xz );
      float w = sin( d * ph - time * 5.0 + iD.w * 6.0 ) * amp * d;
      q.z += w; n = normalize( n + vec3( - cos( d * ph - time * 5.0 ) * amp * 1.5, 0.0, 0.0 ) );
    } else if ( mode == 13 ) {
      q = bfRotY( q, - iC.x * amp ); n = bfRotY( n, - iC.x * amp );
    } else if ( mode == 14 ) {
      float a = - sign( aPivot.z ) * ( 0.22 + sin( time * 46.0 + ph + iD.w * 40.0 ) * amp );
      q = bfRotX( q, a ); n = bfRotX( n, a );
    } else if ( mode == 15 ) {
      float a = amp * iB.z + sin( time * 1.1 + ph + iD.w * 9.0 ) * ( 0.012 + 0.03 * iB.z );
      vec2 d = normalize( aPivot.xz ); float c = cos( a ), s = sin( a );
      float r = dot( q.xz, d ); vec2 side = q.xz - d * r;
      q = vec3( side.x + d.x * ( r * c + q.y * s ), q.y * c - r * s, side.y + d.y * ( r * c + q.y * s ) );
      float nr = dot( n.xz, d ); vec2 ns = n.xz - d * nr;
      n = vec3( ns.x + d.x * ( nr * c + n.y * s ), n.y * c - nr * s, ns.y + d.y * ( nr * c + n.y * s ) );
    }
    p = q + aPivot;
  }
#endif
  if ( iC.y > 0.0 ) {
    float m = iC.y;
    float k = 1.0 - m * 0.9;
    float spread = 1.0 + m * 0.55 + m * 0.25 * sin( p.x * 9.0 + p.z * 7.0 );
    p = vec3( p.x * spread, p.y * k + 0.02 * m, p.z * spread );
    n = normalize( vec3( n.x * k, n.y + m, n.z * k ) );
  }
}
`;

const TOY_VERTEX_PARS = /* glsl */ `
attribute vec3 aColor;
attribute vec4 aMat;
varying vec3 vCol;
varying vec4 vMat;
varying vec3 vWorldP;
varying vec3 vObjP;
varying vec4 vState; // build, damage, opacity, flash
varying float vLampOn;
uniform float uTime;
${RIG_PARS}
`;

const TOY_FRAGMENT_PARS = /* glsl */ `
varying vec3 vCol;
varying vec4 vMat;
varying vec3 vWorldP;
varying vec3 vObjP;
varying vec4 vState;
varying float vLampOn;
uniform vec3 uGhost;
${WORLD_PARS}
${NOISE_PARS}
float bfDither( vec2 p ) { return fract( 52.9829189 * fract( dot( floor( p ), vec2( 0.06711056, 0.00583715 ) ) ) ); }
`;

export interface ToyOptions {
  world: WorldUniforms;
  rigged: boolean;
  height: number;
  /** Real alpha blending (placement ghosts, bench seats). */
  transparent?: boolean;
  doubleSide?: boolean;
  /** Darken edges that turn away from the camera (units). */
  contour?: boolean;
}

function toyDefines(o: ToyOptions): Record<string, string> {
  return { ...(o.rigged ? { BF_RIGGED: '' } : {}), ...(o.contour ? { BF_CONTOUR: '' } : {}) };
}

export function createToyMaterial(o: ToyOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    transparent: !!o.transparent,
    side: o.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: !o.transparent,
  });
  m.defines = { ...m.defines, ...toyDefines(o) };
  const own = { uModelHeight: { value: o.height }, uGhost: { value: new THREE.Color(0, 0, 0) } };
  m.userData.uniforms = own;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.world, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${TOY_VERTEX_PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec3 bfPos = position; vec3 objectNormal = normal;
        bfRig( bfPos, objectNormal, uTime );
        vCol = aColor * mix( vec3( 1.0 ), iA.rgb, aMat.w );
        vMat = aMat; vObjP = position;
        vState = vec4( iC.z, iC.w, iD.x, iA.w );
        vLampOn = iD.y;`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = bfPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWorldP = ( modelMatrix * ( instanceMatrix * vec4( transformed, 1.0 ) ) ).xyz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uModelHeight;\n${TOY_FRAGMENT_PARS}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        diffuseColor.rgb *= vCol;
        ${
          o.transparent
            ? 'diffuseColor.a *= vState.z;'
            : 'if ( vState.z < 0.995 && bfDither( gl_FragCoord.xy ) >= vState.z ) discard;'
        }
        float bfEdge = 0.0;
        if ( vState.x < 0.999 ) {
          float cut = vState.x * uModelHeight * 1.02;
          float wob = bfNoise( vObjP.xz * 5.0 ) * 0.12;
          if ( vObjP.y > cut + wob ) discard;
          bfEdge = smoothstep( cut - 0.16, cut + wob, vObjP.y );
        }
        if ( vState.y > 0.02 ) {
          vec2 cp = vObjP.xz * 1.7 + vObjP.yy * vec2( 1.3, 0.9 );
          float n1 = abs( bfNoise( cp * 1.6 ) - 0.5 );
          float n2 = abs( bfNoise( cp * 3.7 + 9.0 ) - 0.5 );
          float crack = smoothstep( 0.05, 0.0, min( n1, n2 * 1.6 ) - 0.03 * vState.y );
          float soot = smoothstep( 0.75 - 0.5 * vState.y, 1.0, bfNoise( cp * 0.8 + 3.0 ) );
          diffuseColor.rgb *= 1.0 - clamp( crack * smoothstep( 0.05, 0.6, vState.y ) * 0.85 + soot * vState.y * 0.6, 0.0, 0.88 );
        }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        totalEmissiveRadiance += vCol * vMat.z * 3.2 * vLampOn;
        totalEmissiveRadiance += vec3( 1.0, 0.9, 0.75 ) * vState.w * 0.7;
        totalEmissiveRadiance += vec3( 1.0, 0.55, 0.15 ) * bfEdge * 0.8 + uGhost;`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 bfN = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
        outgoingLight += diffuseColor.rgb * bfLamp( vWorldP, bfN );
        float bfFres = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
        #ifdef BF_CONTOUR
        // Dark moulded contour: keeps small figures apart from any ground.
        outgoingLight *= 1.0 - 0.78 * smoothstep( 0.5, 0.92, bfFres );
        #else
        outgoingLight += uRim * ( 0.35 + diffuseColor.rgb ) * bfFres * bfFres * bfFres * ( 0.4 + 0.6 * bfN.y ) * ( 1.0 - vMat.x * 0.6 );
        #endif
        #include <opaque_fragment>
        gl_FragColor.rgb = bfFinish( gl_FragColor.rgb, vWorldP, vViewPosition.z );`,
      );
  };
  m.customProgramCacheKey = () => `toy-${o.rigged}-${!!o.transparent}-${!!o.contour}`;
  return m;
}

function createToyDepth(o: ToyOptions): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.defines = { ...m.defines, ...toyDefines(o) };
  const own = { uModelHeight: { value: o.height } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: o.world.uTime }, own);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vObjP; varying vec2 vCut;\n${RIG_PARS}`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; vec3 bfN = normal; bfRig( transformed, bfN, uTime ); vObjP = position; vCut = vec2( iC.z, iD.x );`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uModelHeight;\nvarying vec3 vObjP; varying vec2 vCut;')
      .replace(
        '#include <map_fragment>',
        'if ( vCut.y < 0.5 || ( vCut.x < 0.999 && vObjP.y > vCut.x * uModelHeight * 1.02 ) ) discard;',
      );
  };
  m.customProgramCacheKey = () => `toydepth-${o.rigged}`;
  return m;
}

/** Per-instance state, reused between pushes to avoid garbage. */
export class Instance {
  r = 1;
  g = 1;
  b = 1;
  flash = 0;
  walkPhase = 0;
  walk = 0;
  action = 0;
  cargo = 0;
  aim = 0;
  melt = 0;
  build = 1;
  damage = 0;
  opacity = 1;
  lamp = 1;
  spin = 0;
  seed = 0;

  reset(): this {
    this.r = this.g = this.b = 1;
    this.flash = this.walkPhase = this.walk = this.action = this.cargo = 0;
    this.aim = this.melt = this.damage = this.spin = this.seed = 0;
    this.build = this.opacity = this.lamp = 1;
    return this;
  }
}

export interface BatchOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
  transparent?: boolean;
  doubleSide?: boolean;
  contour?: boolean;
  capacity?: number;
  renderOrder?: number;
}

/** Many copies of one model, refilled every frame with whatever is in view. */
export class ModelBatch {
  readonly group = new THREE.Group();
  readonly model: Model;
  readonly material: THREE.MeshStandardMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private readonly options: BatchOptions;
  private mesh!: THREE.InstancedMesh;
  private attrs!: THREE.InstancedBufferAttribute[];
  private capacity = 0;
  count = 0;

  constructor(model: Model, world: WorldUniforms, options: BatchOptions = {}) {
    this.model = model;
    this.options = options;
    const o: ToyOptions = {
      world,
      rigged: model.rigged,
      height: model.height,
      transparent: options.transparent,
      doubleSide: options.doubleSide,
      contour: options.contour,
    };
    this.material = createToyMaterial(o);
    this.depth = createToyDepth(o);
    this.allocate(options.capacity ?? 16);
  }

  private allocate(capacity: number): void {
    const old = this.mesh;
    const oldAttrs = this.attrs;
    const src = this.model.geometry;
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(src.attributes)) g.setAttribute(name, src.getAttribute(name));
    g.setIndex(src.index);
    this.attrs = ['iA', 'iB', 'iC', 'iD'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    const mesh = new THREE.InstancedMesh(g, this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = this.options.castShadow ?? true;
    mesh.receiveShadow = this.options.receiveShadow ?? true;
    mesh.customDepthMaterial = this.depth;
    mesh.renderOrder = this.options.renderOrder ?? 4;
    mesh.count = 0;
    if (old) {
      (mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
      oldAttrs.forEach((a, i) => (this.attrs[i].array as Float32Array).set(a.array as Float32Array));
      this.group.remove(old);
      this.release(old);
    }
    this.group.add(mesh);
    this.mesh = mesh;
    this.capacity = capacity;
  }

  /** Frees only what this batch owns; the model's attributes are shared. */
  private release(mesh: THREE.InstancedMesh): void {
    const g = mesh.geometry;
    g.dispose();
    mesh.dispose();
  }

  begin(): void {
    this.count = 0;
  }

  push(matrix: THREE.Matrix4, i: Instance): void {
    if (this.count === this.capacity) this.allocate(this.capacity * 2);
    const n = this.count++;
    matrix.toArray(this.mesh.instanceMatrix.array as Float32Array, n * 16);
    const o = n * 4;
    const [a, b, c, d] = this.attrs;
    const A = a.array as Float32Array;
    const B = b.array as Float32Array;
    const C = c.array as Float32Array;
    const D = d.array as Float32Array;
    A[o] = i.r;
    A[o + 1] = i.g;
    A[o + 2] = i.b;
    A[o + 3] = i.flash;
    B[o] = i.walkPhase;
    B[o + 1] = i.walk;
    B[o + 2] = i.action;
    B[o + 3] = i.cargo;
    C[o] = i.aim;
    C[o + 1] = i.melt;
    C[o + 2] = i.build;
    C[o + 3] = i.damage;
    D[o] = i.opacity;
    D[o + 1] = i.lamp;
    D[o + 2] = i.spin;
    D[o + 3] = i.seed;
  }

  end(): void {
    const { mesh, count } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * 4);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    this.release(this.mesh);
    this.material.dispose();
    this.depth.dispose();
  }
}

const mPos = new THREE.Vector3();
const mQuat = new THREE.Quaternion();
const mEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const mScale = new THREE.Vector3();

/** Compose position, sim facing (radians, +x east / +y south), pitch and roll. */
export function composeMatrix(
  out: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  facing: number,
  pitch = 0,
  roll = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  mEuler.set(roll, -facing, pitch);
  mQuat.setFromEuler(mEuler);
  return out.compose(mPos.set(x, y, z), mQuat, mScale.set(sx, sy, sz));
}
