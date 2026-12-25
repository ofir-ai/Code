import * as THREE from 'three';

/**
 * Uniforms shared by every lit material: fog of war, lamp pools, haze, wind.
 * One object per view, so two views (game and menu) never interfere.
 */
export interface WorldUniforms {
  [name: string]: THREE.IUniform;
  uTime: { value: number };
  uFow: { value: THREE.Texture };
  /** width, height, fog-of-war strength (0 = off), lamp margin in tiles */
  uMap: { value: THREE.Vector4 };
  uLamps: { value: THREE.Texture };
  uLampPower: { value: number };
  uFowDim: { value: THREE.Color };
  uFowDark: { value: THREE.Color };
  uHaze: { value: THREE.Color };
  /** near, far, max */
  uHazeRange: { value: THREE.Vector3 };
  uRim: { value: THREE.Color };
  uSun: { value: THREE.Vector3 };
  /** Ground mist: density, height it reaches, brightness of what is above it. */
  uMist: { value: THREE.Vector3 };
}

export const LAMP_MARGIN = 8;

function solidTexture(r: number, g: number, b: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export function createWorldUniforms(width: number, height: number): WorldUniforms {
  return {
    uTime: { value: 0 },
    uFow: { value: solidTexture(255, 255, 255) },
    uMap: { value: new THREE.Vector4(width, height, 0, LAMP_MARGIN) },
    uLamps: { value: solidTexture(0, 0, 0) },
    uLampPower: { value: 0 },
    uFowDim: { value: new THREE.Color(0.36, 0.4, 0.42) },
    uFowDark: { value: new THREE.Color(0.007, 0.012, 0.008) },
    uHaze: { value: new THREE.Color(0.6, 0.7, 0.75) },
    uHazeRange: { value: new THREE.Vector3(60, 140, 0.35) },
    uRim: { value: new THREE.Color(0.25, 0.28, 0.24) },
    uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
    uMist: { value: new THREE.Vector3(0, 1, 0) },
  };
}

export const WORLD_PARS = /* glsl */ `
uniform float uTime;
uniform sampler2D uFow;
uniform vec4 uMap;
uniform sampler2D uLamps;
uniform float uLampPower;
uniform vec3 uFowDim;
uniform vec3 uFowDark;
uniform vec3 uHaze;
uniform vec3 uHazeRange;
uniform vec3 uRim;
uniform vec3 uMist;

float bfMistHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float bfMistNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( bfMistHash( i ), bfMistHash( i + vec2( 1, 0 ) ), f.x ), mix( bfMistHash( i + vec2( 0, 1 ) ), bfMistHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}

vec3 bfLamp( vec3 p, vec3 n ) {
  if ( uLampPower <= 0.0 ) return vec3( 0.0 );
  vec2 uv = ( p.xz + uMap.w ) / ( uMap.xy + 2.0 * uMap.w );
  vec3 l = texture2D( uLamps, uv ).rgb;
  return l * l * uLampPower * ( 0.62 + 0.38 * n.y ) / ( 1.0 + max( 0.0, p.y - 2.5 ) * 0.22 );
}

vec3 bfFinish( vec3 c, vec3 p, float viewDepth ) {
  float haze = smoothstep( uHazeRange.x, uHazeRange.y, viewDepth ) * uHazeRange.z;
  c = mix( c, uHaze, haze );
  if ( uMist.x > 0.0 ) {
    // Two sheets drifting past each other; lamps burn a hole into them.
    float n = bfMistNoise( p.xz * 0.11 + vec2( uTime * 0.09, uTime * 0.035 ) ) * 0.6 + bfMistNoise( p.xz * 0.27 - vec2( uTime * 0.07, - uTime * 0.05 ) ) * 0.4;
    float m = uMist.x * smoothstep( 0.18, 0.8, n ) * exp( - max( 0.0, p.y ) / uMist.y );
    vec3 lit = bfLamp( p, vec3( 0.0, 1.0, 0.0 ) );
    c = mix( c, uHaze * uMist.z + lit * 0.3, m * ( 1.0 - 0.45 * clamp( max( lit.r, lit.g ), 0.0, 1.0 ) ) );
  }
  if ( uMap.z > 0.0 ) {
    float v = texture2D( uFow, p.xz / uMap.xy ).r;
    float explored = smoothstep( 0.04, 0.46, v );
    float seen = smoothstep( 0.54, 0.96, v );
    float l = dot( c, vec3( 0.3, 0.58, 0.12 ) );
    vec3 dim = mix( vec3( l ), c, 0.6 ) * uFowDim;
    vec3 hid = uFowDark + c * 0.02;
    c = mix( c, mix( hid, mix( dim, c, seen ), explored ), uMap.z );
  }
  return c;
}
`;

export const NOISE_PARS = /* glsl */ `
float bfHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float bfNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( bfHash( i ), bfHash( i + vec2( 1, 0 ) ), f.x ), mix( bfHash( i + vec2( 0, 1 ) ), bfHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
`;

/** Slope of a drifting water surface: three rotated layers, no visible grid. */
export const WATER_PARS = /* glsl */ `
vec2 bfRipple( vec2 p, float t ) {
  mat2 r = mat2( 0.8, 0.6, -0.6, 0.8 );
  vec2 s = vec2( 0.0 ); float a = 1.0; vec2 q = p * 0.9;
  for ( int i = 0; i < 3; i ++ ) {
    vec2 d = q + vec2( t * ( 0.6 + float( i ) * 0.35 ), t * 0.4 );
    float c = bfNoise( d );
    s += a * vec2( bfNoise( d + vec2( 0.3, 0.0 ) ) - c, bfNoise( d + vec2( 0.0, 0.3 ) ) - c );
    q = r * q * 2.1 + 7.3; a *= 0.72;
  }
  return s;
}
`;
