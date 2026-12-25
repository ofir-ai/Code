import * as THREE from 'three';
import { device } from '../../shared/device';
import type { MissionRules } from '../../shared/mission';
import type { WorldUniforms } from './world';

export type Lighting = MissionRules['lighting'];

interface LightPreset {
  sun: string;
  sunPower: number;
  /** Direction towards the sun. */
  dir: [number, number, number];
  sky: string;
  ground: string;
  ambient: number;
  env: number;
  exposure: number;
  haze: string;
  hazeMax: number;
  lamps: number;
  rim: string;
  fowDim: [number, number, number];
  /** Distance the haze starts and is full at. */
  range?: [number, number];
  /** Ground mist: density, height, brightness. */
  mist?: [number, number, number];
}

const RANGE: [number, number] = [60, 140];
const NO_MIST: [number, number, number] = [0, 1, 1];

const PRESETS: Record<Lighting, LightPreset> = {
  morning: {
    sun: '#ffe0b0', sunPower: 3.5, dir: [-0.82, 0.78, 0.34], sky: '#bcd8ee', ground: '#6c6a3f', ambient: 0.95, env: 0.42,
    exposure: 1.0, haze: '#cfdcd0', hazeMax: 0.34, lamps: 0.08, rim: '#5d6350', fowDim: [0.34, 0.37, 0.38],
  },
  noon: {
    sun: '#fff3da', sunPower: 3.9, dir: [-0.42, 1.0, 0.36], sky: '#bfe0f5', ground: '#77764a', ambient: 1.0, env: 0.45,
    exposure: 0.98, haze: '#d3e2df', hazeMax: 0.28, lamps: 0.05, rim: '#555c50', fowDim: [0.34, 0.37, 0.38],
  },
  afternoon: {
    sun: '#ffd397', sunPower: 3.7, dir: [0.72, 0.82, 0.4], sky: '#b4cfe4', ground: '#7a6a3f', ambient: 0.9, env: 0.42,
    exposure: 1.0, haze: '#e2d6b8', hazeMax: 0.34, lamps: 0.1, rim: '#6a5d45', fowDim: [0.34, 0.36, 0.37],
  },
  dusk: {
    sun: '#ff9a56', sunPower: 2.9, dir: [0.9, 0.5, 0.26], sky: '#8f94c0', ground: '#5c4b45', ambient: 1.0, env: 0.4,
    exposure: 1.06, haze: '#b98d86', hazeMax: 0.4, lamps: 0.5, rim: '#7c5a4c', fowDim: [0.34, 0.33, 0.4],
  },
  night: {
    sun: '#9dbcff', sunPower: 0.62, dir: [-0.5, 0.95, 0.4], sky: '#5273b8', ground: '#1d2742', ambient: 0.52, env: 0.13,
    exposure: 1.0, haze: '#141d33', hazeMax: 0.4, lamps: 0.8, rim: '#5f80bd', fowDim: [0.3, 0.33, 0.42],
  },
  overcast: {
    sun: '#e6ecf0', sunPower: 1.7, dir: [-0.35, 1.0, 0.3], sky: '#c6d3da', ground: '#6a6d58', ambient: 1.75, env: 0.55,
    exposure: 1.0, haze: '#b9c5c8', hazeMax: 0.42, lamps: 0.15, rim: '#5f6a6a', fowDim: [0.34, 0.37, 0.4],
  },
  /** One window, one moon. */
  shed: {
    sun: '#8fb2f0', sunPower: 0.75, dir: [-0.78, 0.66, 0.42], sky: '#46598c', ground: '#241c18', ambient: 0.42, env: 0.09,
    exposure: 1.0, haze: '#0c1120', hazeMax: 0.4, lamps: 0.85, rim: '#56709f', fowDim: [0.24, 0.27, 0.36],
  },
  /** The same shed after somebody found the switch. */
  lamplight: {
    sun: '#ffcf8c', sunPower: 3.1, dir: [0.34, 1.0, -0.28], sky: '#ffe0b0', ground: '#6a4c2c', ambient: 0.85, env: 0.34,
    exposure: 1.02, haze: '#5a4630', hazeMax: 0.3, lamps: 0.2, rim: '#7c6242', fowDim: [0.36, 0.33, 0.29],
  },
  /** Under the lawn. Light is what you bring along. */
  burrow: {
    sun: '#8f9ab0', sunPower: 0.34, dir: [-0.3, 1.0, 0.45], sky: '#4d5570', ground: '#20150d', ambient: 0.3, env: 0.05,
    exposure: 1.0, haze: '#050403', hazeMax: 0.4, lamps: 1.05, rim: '#6a5f58', fowDim: [0.2, 0.21, 0.27],
  },
  mist: {
    sun: '#b9cbe6', sunPower: 0.7, dir: [-0.4, 1.0, 0.36], sky: '#8296b4', ground: '#333c40', ambient: 0.78, env: 0.18,
    exposure: 1.0, haze: '#76879a', hazeMax: 0.62, lamps: 0.8, rim: '#7d93b0', fowDim: [0.38, 0.42, 0.48], range: [34, 92], mist: [0.72, 1.7, 0.46],
  },
  dawn: {
    sun: '#ffb37e', sunPower: 3.1, dir: [0.86, 0.5, 0.34], sky: '#cfc0dc', ground: '#6a5a44', ambient: 1.0, env: 0.4,
    exposure: 1.04, haze: '#f0c4a4', hazeMax: 0.42, lamps: 0.22, rim: '#8a6a58', fowDim: [0.36, 0.34, 0.38], mist: [0.2, 0.9, 0.7],
  },
  /** Daylight through the window over the sink. */
  kitchen: {
    sun: '#fff0cf', sunPower: 2.9, dir: [0.62, 0.95, -0.3], sky: '#dfe8ee', ground: '#8d8474', ambient: 1.25, env: 0.5,
    exposure: 0.98, haze: '#d8d4c6', hazeMax: 0.26, lamps: 0.05, rim: '#686050', fowDim: [0.36, 0.37, 0.38],
  },
  /** Floor lamp, evening, somebody forgot to switch it off. */
  lounge: {
    sun: '#ffcb8a', sunPower: 2.7, dir: [-0.5, 0.9, -0.24], sky: '#ffdcb0', ground: '#6b4b36', ambient: 0.95, env: 0.34,
    exposure: 1.02, haze: '#6a5140', hazeMax: 0.3, lamps: 0.3, rim: '#7f6148', fowDim: [0.36, 0.33, 0.31],
  },
  /** Nothing but the glow of a screen left on. */
  tv: {
    sun: '#8fc0ff', sunPower: 0.95, dir: [0.2, 0.72, -0.66], sky: '#4a5f94', ground: '#1c1a28', ambient: 0.46, env: 0.1,
    exposure: 1.0, haze: '#0b101e', hazeMax: 0.42, lamps: 0.9, rim: '#5c78a8', fowDim: [0.24, 0.27, 0.36],
  },
};

/** Presets as plain numbers, so any two can be mixed. */
interface Look {
  colors: Record<'sun' | 'sky' | 'ground' | 'haze' | 'rim' | 'fowDim', THREE.Color>;
  dir: THREE.Vector3;
  n: Record<'sunPower' | 'ambient' | 'env' | 'exposure' | 'hazeMax' | 'lamps' | 'near' | 'far' | 'mist' | 'mistHeight' | 'mistLight', number>;
}

function look(kind: Lighting): Look {
  const p = PRESETS[kind];
  const [near, far] = p.range ?? RANGE;
  const [mist, mistHeight, mistLight] = p.mist ?? NO_MIST;
  return {
    colors: {
      sun: new THREE.Color(p.sun), sky: new THREE.Color(p.sky), ground: new THREE.Color(p.ground), haze: new THREE.Color(p.haze),
      rim: new THREE.Color(p.rim), fowDim: new THREE.Color().setRGB(...p.fowDim),
    },
    dir: new THREE.Vector3(...p.dir).normalize(),
    n: { sunPower: p.sunPower, ambient: p.ambient, env: p.env, exposure: p.exposure, hazeMax: p.hazeMax, lamps: p.lamps, near, far, mist, mistHeight, mistLight },
  };
}

function blend(a: Look, b: Look, t: number): Look {
  const out = look('noon');
  for (const k of Object.keys(out.colors) as (keyof Look['colors'])[]) out.colors[k].copy(a.colors[k]).lerp(b.colors[k], t);
  for (const k of Object.keys(out.n) as (keyof Look['n'])[]) out.n[k] = a.n[k] + (b.n[k] - a.n[k]) * t;
  out.dir.copy(a.dir).lerp(b.dir, t).normalize();
  return out;
}

/** Renderer, lights and the view-fitted shadow map. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 220);
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x666644, 1);
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private quality: 'low' | 'high';
  private readonly sunDir = new THREE.Vector3();
  private readonly lightBasis = new THREE.Matrix4();
  private readonly lightToWorld = new THREE.Matrix4();
  private readonly tmp = new THREE.Vector3();
  private lost = false;
  private width = 1;
  private height = 1;
  /** Share of the usual pixels drawn on a touch device that cannot keep up. */
  private sharpness = 1;
  /** `before` is the time per frame, in seconds, before the last cut. */
  private readonly pace = { time: 0, frames: 0, before: 0, settled: false };
  private current: Look = look('noon');
  private change: { from: Look; to: Look; t: number; seconds: number } | null = null;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly world: WorldUniforms,
    quality: 'low' | 'high',
    lighting: Lighting,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance', alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x0c120b, 1);
    // Reset by hand so the numbers include the shadow pass.
    this.renderer.info.autoReset = false;
    this.scene.matrixWorldAutoUpdate = true;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.quality = quality;
    this.setQuality(quality);
    this.buildEnvironment();
    this.setLighting(lighting);
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  private onLost = (e: Event): void => {
    e.preventDefault();
    this.lost = true;
  };
  private onRestored = (): void => {
    this.lost = false;
    this.buildEnvironment();
  };

  /** Small studio: sky gradient, a soft sun panel and warm ground bounce. */
  private buildEnvironment(): void {
    this.envTarget?.dispose();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 p; void main(){ vec3 d = normalize(p);
          vec3 c = mix( vec3(0.55,0.72,0.9), vec3(1.0,1.05,1.1), smoothstep(-0.05,0.35,d.y) );
          c = mix( c, vec3(0.35,0.55,0.95), smoothstep(0.35,1.0,d.y) );
          c = mix( vec3(0.16,0.17,0.08), c, smoothstep(-0.12,0.04,d.y) );
          float sun = pow( max(0.0, dot(d, normalize(vec3(-0.5,0.8,0.5)))), 60.0 );
          c += vec3(9.0,8.0,6.0) * sun;
          float win = smoothstep(0.86,0.9,dot(d, normalize(vec3(0.6,0.55,0.45))));
          c += vec3(1.6,1.7,1.8) * win;
          gl_FragColor = vec4(c,1.0); }`,
      }),
    );
    s.add(sky);
    this.envTarget = pmrem.fromScene(s, 0.02);
    this.scene.environment = this.envTarget.texture;
    sky.geometry.dispose();
    (sky.material as THREE.Material).dispose();
    pmrem.dispose();
  }

  /** Switch to another preset, over `seconds` if given. */
  setLighting(kind: Lighting, seconds = 0): void {
    const to = look(kind);
    this.change = seconds > 0 ? { from: this.current, to, t: 0, seconds } : null;
    if (!this.change) this.apply(to);
  }

  /** Moves a running change along. */
  update(dt: number): void {
    const c = this.change;
    if (!c || dt <= 0) return;
    c.t = Math.min(1, c.t + dt / c.seconds);
    this.apply(blend(c.from, c.to, c.t * c.t * (3 - 2 * c.t)));
    if (c.t >= 1) this.change = null;
  }

  private apply(p: Look): void {
    this.current = p;
    const w = this.world;
    this.sun.color.copy(p.colors.sun);
    this.sun.intensity = p.n.sunPower;
    this.sunDir.copy(p.dir);
    w.uSun.value.copy(this.sunDir);
    this.hemi.color.copy(p.colors.sky);
    this.hemi.groundColor.copy(p.colors.ground);
    this.hemi.intensity = p.n.ambient;
    this.scene.environmentIntensity = p.n.env;
    this.renderer.toneMappingExposure = p.n.exposure;
    w.uHaze.value.copy(p.colors.haze);
    w.uHazeRange.value.set(p.n.near, p.n.far, p.n.hazeMax);
    w.uLampPower.value = p.n.lamps;
    w.uRim.value.copy(p.colors.rim);
    w.uFowDim.value.copy(p.colors.fowDim);
    w.uMist.value.set(p.n.mist, p.n.mistHeight, p.n.mistLight);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sunDir).normalize();
    const up = new THREE.Vector3().crossVectors(this.sunDir, right);
    this.lightToWorld.makeBasis(right, up, this.sunDir);
    this.lightBasis.copy(this.lightToWorld).invert();
  }

  setQuality(q: 'low' | 'high'): void {
    this.quality = q;
    this.sharpness = 1;
    this.pace.before = 0;
    this.pace.settled = false;
    const on = q === 'high';
    this.renderer.shadowMap.enabled = on;
    this.sun.castShadow = on;
    const size = 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  /**
   * Phones differ a lot in speed and nobody looks for a setting while the ants
   * are coming: if two seconds in a row are slow, draw fewer pixels. If that
   * does not help, the pixels were not the trouble, and they come back.
   */
  adapt(dt: number): void {
    // One long frame is a hitch, not a slow phone.
    if (dt <= 0 || dt > 0.3) return;
    this.pace.time += dt;
    this.pace.frames++;
    if (this.pace.time < 2) return;
    const { pace } = this;
    const frame = pace.time / pace.frames;
    const useless = pace.before > 0 && frame > pace.before * 0.96;
    pace.time = pace.frames = 0;
    if (pace.settled) return;
    if (useless) {
      this.sharpness /= 0.8;
      pace.settled = true;
    } else {
      if (frame < 1 / 34 || this.sharpness < 0.6) return void (pace.before = 0);
      this.sharpness *= 0.8;
      pace.before = frame;
    }
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const cap = this.quality === 'low' ? (device.touch ? 1.5 : 1) : 2;
    const ratio = Math.min(cap, window.devicePixelRatio || 1) * (device.touch ? this.sharpness : 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /** Centre the shadow map on what the camera sees, snapped to texels. */
  fitShadow(cx: number, cy: number, cz: number, radius: number): void {
    if (!this.sun.castShadow) {
      this.sun.position.set(cx, cy, cz).addScaledVector(this.sunDir, 60);
      this.sun.target.position.set(cx, cy, cz);
      return;
    }
    const r = Math.ceil(radius);
    const texel = (r * 2) / this.sun.shadow.mapSize.x;
    const v = this.tmp.set(cx, cy, cz).applyMatrix4(this.lightBasis);
    v.x = Math.round(v.x / texel) * texel;
    v.y = Math.round(v.y / texel) * texel;
    v.applyMatrix4(this.lightToWorld);
    this.sun.target.position.copy(v);
    this.sun.position.copy(v).addScaledVector(this.sunDir, 70);
    const cam = this.sun.shadow.camera;
    if (cam.right !== r) {
      cam.left = cam.bottom = -r;
      cam.right = cam.top = r;
      cam.near = 1;
      cam.far = 140;
      cam.updateProjectionMatrix();
    }
    this.sun.target.updateMatrixWorld();
  }

  render(): void {
    if (this.lost) return;
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.envTarget?.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
