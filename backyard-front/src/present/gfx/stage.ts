import * as THREE from 'three';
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
}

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
};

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
  private readonly tmp = new THREE.Vector3();
  private lost = false;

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

  setLighting(kind: Lighting): void {
    const p = PRESETS[kind];
    const w = this.world;
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunPower;
    this.sunDir.set(...p.dir).normalize();
    w.uSun.value.copy(this.sunDir);
    this.hemi.color.set(p.sky);
    this.hemi.groundColor.set(p.ground);
    this.hemi.intensity = p.ambient;
    this.scene.environmentIntensity = p.env;
    this.renderer.toneMappingExposure = p.exposure;
    w.uHaze.value.set(p.haze);
    w.uHazeRange.value.z = p.hazeMax;
    w.uLampPower.value = p.lamps;
    w.uRim.value.set(p.rim);
    w.uFowDim.value.setRGB(...p.fowDim);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sunDir).normalize();
    const up = new THREE.Vector3().crossVectors(this.sunDir, right);
    this.lightBasis.makeBasis(right, up, this.sunDir).invert();
  }

  setQuality(q: 'low' | 'high'): void {
    this.quality = q;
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

  resize(width: number, height: number): void {
    const cap = this.quality === 'low' ? 1 : 2;
    const ratio = Math.min(cap, window.devicePixelRatio || 1);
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
    v.applyMatrix4(new THREE.Matrix4().copy(this.lightBasis).invert());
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
