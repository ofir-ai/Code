import * as THREE from 'three';
import { SURFACES, SURFACE_DEFS, elevationAt, type MapDef, type Surface, type TerrainGrid } from '../../shared/terrain';
import { hash2, valueNoise } from '../../shared/rng';
import { TEXTURE_TILES, surfacePixels } from './textures';
import { NOISE_PARS, WATER_PARS, WORLD_PARS, type WorldUniforms } from './world';

/** Ground drawn beyond the playable map on every side, in tiles. */
export const MARGIN = 30;

const BACKDROP_SURFACE: Record<MapDef['backdrop'], Surface> = {
  fence: 'lawn',
  hedge: 'lawn',
  patio: 'patio',
  house: 'stone',
  garden: 'mulch',
  shed: 'wood',
  earth: 'earth',
  kitchen: 'tile',
  lounge: 'wood',
  playroom: 'carpet',
};

const HARD: ReadonlySet<Surface> = new Set<Surface>(['patio', 'wood', 'tile', 'rug']);

const ROUGHNESS: Record<Surface, number> = {
  lawn: 0.92, dirt: 0.96, sand: 0.95, patio: 0.72, mulch: 0.9, mud: 0.42, tallgrass: 0.95, water: 0.07, moss: 0.97, wood: 0.7, stone: 0.68, earth: 0.98, tile: 0.34, carpet: 0.98, rug: 0.96,
};
const RELIEF: Record<Surface, number> = {
  lawn: 0.07, dirt: 0.075, sand: 0.07, patio: 0.035, mulch: 0.12, mud: 0.06, tallgrass: 0.08, water: 0, moss: 0.08, wood: 0.05, stone: 0.1, earth: 0.1, tile: 0.025, carpet: 0.06, rug: 0.05,
};
const EARTH = SURFACES.indexOf('earth');

/** Ground height that also works outside the playable map. */
export function groundAt(t: TerrainGrid, x: number, y: number): number {
  const inside = elevationAt(t, x, y);
  const d = Math.max(0, -x, x - t.width, -y, y - t.height);
  if (d === 0) return inside;
  // Solid ground goes on for ever.
  const edge = t.surface[Math.max(0, Math.min(t.height - 1, Math.floor(y))) * t.width + Math.max(0, Math.min(t.width - 1, Math.floor(x)))];
  return inside * (edge === EARTH ? 1 : Math.max(0, 1 - d / 14)) + (valueNoise(x * 0.14 + 60, y * 0.14 + 60, 5) - 0.5) * Math.min(0.5, d * 0.05);
}

function textureFloat(data: Float32Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** GLSL: bilinear ground height for decals, water and grass. */
export const HEIGHT_PARS = /* glsl */ `
uniform sampler2D uHeights;
uniform vec4 uHeightInfo; // columns, rows, offset, 0
float bfGround( vec2 p ) {
  vec2 q = clamp( p + uHeightInfo.z, vec2( 0.0 ), uHeightInfo.xy - 1.001 );
  ivec2 i = ivec2( floor( q ) ); vec2 f = q - vec2( i );
  float a = texelFetch( uHeights, i, 0 ).r;
  float b = texelFetch( uHeights, i + ivec2( 1, 0 ), 0 ).r;
  float c = texelFetch( uHeights, i + ivec2( 0, 1 ), 0 ).r;
  float d = texelFetch( uHeights, i + ivec2( 1, 1 ), 0 ).r;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}
`;

export interface HeightUniforms {
  [name: string]: THREE.IUniform;
  uHeights: { value: THREE.Texture };
  uHeightInfo: { value: THREE.Vector4 };
}

export class TerrainView {
  readonly group = new THREE.Group();
  readonly heights: HeightUniforms;
  /** Surface index (into SURFACES) for the extended grid. */
  readonly surface: Uint8Array;
  readonly cols: number;
  readonly rows: number;
  private readonly mesh: THREE.Mesh;
  private readonly flood: THREE.Mesh;
  private readonly floodLevel = { value: -100 };
  private readonly disposables: { dispose(): void }[] = [];

  constructor(map: MapDef, readonly grid: TerrainGrid, world: WorldUniforms, quality: 'low' | 'high', maxAnisotropy: number) {
    const W = (this.cols = grid.width + MARGIN * 2);
    const H = (this.rows = grid.height + MARGIN * 2);
    this.surface = this.extendSurface(map, W, H);

    // Elevation of the extended grid, shared with decals, grass and water.
    const ev = new Float32Array((W + 1) * (H + 1));
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) ev[j * (W + 1) + i] = groundAt(grid, i - MARGIN, j - MARGIN);
    const heightTex = textureFloat(ev, W + 1, H + 1);
    this.heights = {
      uHeights: { value: heightTex },
      uHeightInfo: { value: new THREE.Vector4(W + 1, H + 1, MARGIN, 0) },
    };

    const geometry = this.buildGeometry(ev, W, H);
    const { material, textures } = this.buildMaterial(world, quality, maxAnisotropy);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0;
    this.group.add(this.mesh);

    this.flood = this.buildFlood(world, W, H);
    this.group.add(this.flood);
    this.disposables.push(geometry, material, heightTex, ...textures, this.flood.geometry, this.flood.material as THREE.Material);
  }

  private extendSurface(map: MapDef, W: number, H: number): Uint8Array {
    const { grid } = this;
    const out = new Uint8Array(W * H);
    const beyond = SURFACES.indexOf(BACKDROP_SURFACE[map.backdrop]);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = i - MARGIN;
        const y = j - MARGIN;
        const cx = Math.max(0, Math.min(grid.width - 1, x));
        const cy = Math.max(0, Math.min(grid.height - 1, y));
        const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
        const edge = grid.surface[cy * grid.width + cx];
        // Surfaces run on a little past the edge, then give way to the backdrop.
        const run = 2 + valueNoise(x * 0.3 + 40, y * 0.3 + 40, map.seed) * 5;
        out[j * W + i] = d <= run ? edge : beyond;
      }
    return out;
  }

  private buildGeometry(ev: Float32Array, W: number, H: number): THREE.BufferGeometry {
    const n = (W + 1) * (H + 1);
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const at = (i: number, j: number) => ev[Math.max(0, Math.min(H, j)) * (W + 1) + Math.max(0, Math.min(W, i))];
    for (let j = 0, k = 0; j <= H; j++)
      for (let i = 0; i <= W; i++, k += 3) {
        pos[k] = i - MARGIN;
        pos[k + 1] = at(i, j);
        pos[k + 2] = j - MARGIN;
        const dx = (at(i - 1, j) - at(i + 1, j)) / 2;
        const dz = (at(i, j - 1) - at(i, j + 1)) / 2;
        const l = Math.hypot(dx, 1, dz);
        nor[k] = dx / l;
        nor[k + 1] = 1 / l;
        nor[k + 2] = dz / l;
      }
    const idx = new Uint32Array(W * H * 6);
    for (let j = 0, k = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const a = j * (W + 1) + i;
        idx[k++] = a;
        idx[k++] = a + W + 1;
        idx[k++] = a + 1;
        idx[k++] = a + 1;
        idx[k++] = a + W + 1;
        idx[k++] = a + W + 2;
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  private buildMaterial(world: WorldUniforms, quality: 'low' | 'high', anisotropy: number): { material: THREE.Material; textures: THREE.Texture[] } {
    const used = [...new Set(this.surface)].sort((a, b) => a - b);
    const size = quality === 'high' ? 1024 : 512;
    const data = new Uint8Array(size * size * 4 * used.length);
    used.forEach((s, layer) => data.set(surfacePixels(SURFACES[s], size), layer * size * size * 4));
    const layers = new THREE.DataArrayTexture(data, size, size, used.length);
    layers.format = THREE.RGBAFormat;
    layers.colorSpace = THREE.SRGBColorSpace;
    layers.wrapS = layers.wrapT = THREE.RepeatWrapping;
    layers.minFilter = THREE.LinearMipmapLinearFilter;
    layers.magFilter = THREE.LinearFilter;
    layers.generateMipmaps = true;
    layers.anisotropy = Math.min(4, anisotropy);
    layers.needsUpdate = true;

    const W = this.cols;
    const H = this.rows;
    const index = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const s = SURFACES[this.surface[i]];
      index[i * 4] = used.indexOf(this.surface[i]);
      index[i * 4 + 1] = HARD.has(s) ? 255 : 0;
    }
    const indexTex = new THREE.DataTexture(index, W, H);
    indexTex.minFilter = indexTex.magFilter = THREE.NearestFilter;
    indexTex.needsUpdate = true;

    // Soft contact darkening around props.
    const { width: w, height: h, blocked } = this.grid;
    const ao = new Uint8Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const x = i + di;
            const y = j + dj;
            if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
            const k = y * w + x;
            if (blocked[k] && SURFACE_DEFS[SURFACES[this.grid.surface[k]]].speed > 0) sum += di === 0 && dj === 0 ? 3 : 1;
          }
        ao[j * w + i] = Math.min(255, (sum / 11) * 255);
      }
    const aoTex = new THREE.DataTexture(ao, w, h, THREE.RedFormat);
    aoTex.minFilter = aoTex.magFilter = THREE.LinearFilter;
    aoTex.needsUpdate = true;

    const rough = used.map((s) => ROUGHNESS[SURFACES[s]]);
    const relief = used.map((s) => RELIEF[SURFACES[s]]);
    const waterLayer = used.indexOf(SURFACES.indexOf('water'));
    const earthLayer = used.indexOf(EARTH);
    const grassLayers = used.map((s) => (SURFACES[s] === 'lawn' || SURFACES[s] === 'tallgrass' || SURFACES[s] === 'moss' ? 1 : 0));
    const n = used.length;
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, world, {
        uLayers: { value: layers },
        uIndex: { value: indexTex },
        uContact: { value: aoTex },
        uRough: { value: rough },
        uRelief: { value: relief },
        uGreen: { value: grassLayers },
        uFlood: this.floodLevel,
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldP = transformed;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          varying vec3 vWorldP;
          uniform mediump sampler2DArray uLayers;
          uniform sampler2D uIndex;
          uniform sampler2D uContact;
          uniform float uRough[${n}];
          uniform float uRelief[${n}];
          uniform float uGreen[${n}];
          uniform float uFlood;
          ${WORLD_PARS}
          ${NOISE_PARS}
          ${WATER_PARS}
          vec4 bfTile( ivec2 p ) { return texelFetch( uIndex, clamp( p, ivec2( 0 ), ivec2( ${W - 1}, ${H - 1} ) ), 0 ); }
          int bfId( vec4 t ) { return int( t.r * 255.0 + 0.5 ); }`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          float bfRough = 0.9; float bfHeight = 0.0; float bfRelief = 0.0; float bfWater = 0.0;
          {
            vec2 tp = vWorldP.xz + ${MARGIN.toFixed(1)};
            vec2 uv = vWorldP.xz / ${TEXTURE_TILES.toFixed(1)};
            vec2 dx = dFdx( uv ); vec2 dy = dFdy( uv );
            vec2 q = tp - 0.5;
            ivec2 i = ivec2( floor( q ) );
            vec4 t0 = bfTile( i ); vec4 t1 = bfTile( i + ivec2( 1, 0 ) ); vec4 t2 = bfTile( i + ivec2( 0, 1 ) ); vec4 t3 = bfTile( i + ivec2( 1, 1 ) );
            float hard = max( max( t0.g, t1.g ), max( t2.g, t3.g ) );
            if ( hard < 0.5 ) {
              q += ( vec2( bfNoise( tp * 1.25 ), bfNoise( tp * 1.25 + 17.0 ) ) - 0.5 ) * 0.95 + ( vec2( bfNoise( tp * 4.3 + 5.0 ), bfNoise( tp * 4.3 + 31.0 ) ) - 0.5 ) * 0.35;
              i = ivec2( floor( q ) );
              t0 = bfTile( i ); t1 = bfTile( i + ivec2( 1, 0 ) ); t2 = bfTile( i + ivec2( 0, 1 ) ); t3 = bfTile( i + ivec2( 1, 1 ) );
            }
            vec2 f = q - vec2( i );
            if ( hard < 0.5 ) f = smoothstep( 0.05, 0.95, f );
            int a = bfId( t0 ), b = bfId( t1 ), c = bfId( t2 ), d = bfId( t3 );
            vec4 col; float green;
            if ( a == b && a == c && a == d ) {
              col = textureGrad( uLayers, vec3( uv, float( a ) ), dx, dy );
              bfRough = uRough[ a ]; bfRelief = uRelief[ a ]; green = uGreen[ a ];
              bfWater = a == ${waterLayer} ? 1.0 : 0.0;
            } else {
              vec4 w = vec4( ( 1.0 - f.x ) * ( 1.0 - f.y ), f.x * ( 1.0 - f.y ), ( 1.0 - f.x ) * f.y, f.x * f.y );
              if ( hard > 0.5 ) {
                // Paving keeps a crisp rim: threshold its bilinear coverage, which
                // turns tile staircases into clean diagonals, with a little spill.
                vec4 g = vec4( t0.g, t1.g, t2.g, t3.g );
                float cover = dot( w, g );
                if ( cover > 0.001 && cover < 0.999 ) {
                  float spill = ( bfNoise( tp * 2.3 + 3.0 ) - 0.5 ) * 0.34 + ( bfNoise( tp * 7.0 ) - 0.5 ) * 0.12;
                  float rim = smoothstep( 0.46, 0.54, cover + spill );
                  w = w * g * ( rim / cover ) + w * ( 1.0 - g ) * ( ( 1.0 - rim ) / ( 1.0 - cover ) );
                }
              }
              vec4 c0 = textureGrad( uLayers, vec3( uv, float( a ) ), dx, dy );
              vec4 c1 = textureGrad( uLayers, vec3( uv, float( b ) ), dx, dy );
              vec4 c2 = textureGrad( uLayers, vec3( uv, float( c ) ), dx, dy );
              vec4 c3 = textureGrad( uLayers, vec3( uv, float( d ) ), dx, dy );
              vec4 h = ( w + vec4( c0.a, c1.a, c2.a, c3.a ) * 0.5 * smoothstep( 0.0, 0.15, w ) );
              float top = max( max( h.x, h.y ), max( h.z, h.w ) ) - 0.2;
              h = max( h - top, 0.0 ); h /= h.x + h.y + h.z + h.w;
              col = c0 * h.x + c1 * h.y + c2 * h.z + c3 * h.w;
              bfRough = uRough[ a ] * h.x + uRough[ b ] * h.y + uRough[ c ] * h.z + uRough[ d ] * h.w;
              bfRelief = uRelief[ a ] * h.x + uRelief[ b ] * h.y + uRelief[ c ] * h.z + uRelief[ d ] * h.w;
              green = uGreen[ a ] * h.x + uGreen[ b ] * h.y + uGreen[ c ] * h.z + uGreen[ d ] * h.w;
              bfWater = ( a == ${waterLayer} ? h.x : 0.0 ) + ( b == ${waterLayer} ? h.y : 0.0 ) + ( c == ${waterLayer} ? h.z : 0.0 ) + ( d == ${waterLayer} ? h.w : 0.0 );
            }
            float macro = bfNoise( vWorldP.xz * 0.13 + 3.0 ) * 0.62 + bfNoise( vWorldP.xz * 0.47 + 11.0 ) * 0.38;
            vec3 tone = mix( vec3( 0.84 ), vec3( 1.16 ), macro );
            tone = mix( tone, mix( vec3( 0.78, 0.86, 0.78 ), vec3( 1.26, 1.14, 0.92 ), macro ), green );
            diffuseColor.rgb = col.rgb * tone;
            bfHeight = col.a;
            float contact = texture2D( uContact, vWorldP.xz / uMap.xy ).r;
            if ( vWorldP.x < 0.0 || vWorldP.z < 0.0 || vWorldP.x > uMap.x || vWorldP.z > uMap.y ) contact = 0.0;
            diffuseColor.rgb *= 1.0 - 0.42 * contact;
            // Everything that was under the flood stays dark and shiny.
            ${
              earthLayer < 0
                ? ''
                : `// Tunnel walls catch the light; the soil they are cut from stays black.
            if ( a == ${earthLayer} || d == ${earthLayer} ) diffuseColor.rgb *= mix( 1.0, 0.16, smoothstep( 0.9, 2.5, vWorldP.y + ( bfNoise( tp * 1.7 ) - 0.5 ) * 0.7 ) );`
            }
            float wet = smoothstep( uFlood + 0.35, uFlood - 0.05, vWorldP.y );
            diffuseColor.rgb *= 1.0 - 0.4 * wet; bfRough = mix( bfRough, 0.35, wet );
          }`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bfRough;')
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          {
            vec3 sx = dFdx( - vViewPosition ); vec3 sy = dFdy( - vViewPosition );
            vec3 r1 = cross( sy, normal ); vec3 r2 = cross( normal, sx );
            float det = dot( sx, r1 );
            vec3 grad = sign( det ) * ( dFdx( bfHeight ) * r1 + dFdy( bfHeight ) * r2 );
            normal = normalize( abs( det ) * normal - grad * bfRelief * 1.7 );
            if ( bfWater > 0.01 ) {
              vec2 r = bfRipple( vWorldP.xz * 1.5, uTime * 0.55 );
              vec3 wn = normalize( ( viewMatrix * vec4( normalize( vec3( r.x * 0.9, 1.0, r.y * 0.9 ) ), 0.0 ) ).xyz );
              normal = normalize( mix( normal, wn, bfWater ) );
              diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.42, 0.62, 0.66 ), bfWater );
              roughnessFactor = mix( roughnessFactor, 0.06, bfWater );
            }
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          outgoingLight += diffuseColor.rgb * bfLamp( vWorldP, vec3( 0.0, 1.0, 0.0 ) );
          #include <opaque_fragment>
          gl_FragColor.rgb = bfFinish( gl_FragColor.rgb, vWorldP, vViewPosition.z );`,
        );
    };
    m.customProgramCacheKey = () => `terrain-${n}-${W}-${H}-${waterLayer}-${earthLayer}`;
    return { material: m, textures: [layers, indexTex, aoTex] };
  }

  private buildFlood(world: WorldUniforms, W: number, H: number): THREE.Mesh {
    const g = new THREE.PlaneGeometry(W, H, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(W / 2 - MARGIN, 0, H / 2 - MARGIN);
    const m = new THREE.MeshStandardMaterial({ color: '#3f6f78', roughness: 0.06, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, world, this.heights);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWorldP;\nfloat bfDepth;\n${WORLD_PARS}\n${NOISE_PARS}\n${WATER_PARS}\n${HEIGHT_PARS}`)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          bfDepth = vWorldP.y - bfGround( vWorldP.xz );
          if ( bfDepth < 0.0 ) discard;
          float deep = smoothstep( 0.0, 0.9, bfDepth );
          float ripple = bfNoise( vWorldP.xz * 3.0 + uTime * 0.5 );
          float foam = smoothstep( 0.16, 0.02, bfDepth + ( ripple - 0.5 ) * 0.12 ) * ( 0.55 + 0.45 * sin( uTime * 1.6 + bfDepth * 40.0 ) );
          diffuseColor.rgb = mix( vec3( 0.05, 0.13, 0.11 ), vec3( 0.012, 0.05, 0.065 ), deep );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.8, 0.9, 0.9 ), foam * 0.7 );
          diffuseColor.a = mix( 0.34, 0.8, deep ) + foam * 0.3;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          {
            vec2 r = bfRipple( vWorldP.xz * 1.2, uTime * 0.7 );
            normal = normalize( ( viewMatrix * vec4( normalize( vec3( r.x * 0.85, 1.0, r.y * 0.85 ) ), 0.0 ) ).xyz );
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `outgoingLight += diffuseColor.rgb * bfLamp( vWorldP, vec3( 0.0, 1.0, 0.0 ) );
          #include <opaque_fragment>
          gl_FragColor.rgb = bfFinish( gl_FragColor.rgb, vWorldP, vViewPosition.z );`,
        );
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 6;
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Follows state.waterLevel; -Infinity hides the sheet. */
  setWater(level: number, dt: number): void {
    const f = this.floodLevel;
    if (!Number.isFinite(level)) {
      this.flood.visible = false;
      f.value = -100;
      return;
    }
    f.value = f.value < -50 ? level : f.value + (level - f.value) * Math.min(1, dt * 6);
    this.flood.visible = true;
    this.flood.position.y = f.value;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }
}

/** Deterministic scatter value, shared by grass and backdrop placement. */
export const scatterHash = (i: number, j: number, k: number): number => hash2(i * 3 + k * 101 + 7, j * 5 + k * 57 + 3, 4711 + k);
