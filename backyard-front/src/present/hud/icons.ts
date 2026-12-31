import * as THREE from 'three';
import { UPGRADE_DEFS, isAntBuilding } from '../../shared/catalog';
import type { BuildingType, NodeType, RivalId, SupportId, UnitType, UpgradeId } from '../../shared/types';
import { buildingModel, cachedModel, nodeModel, unitModel, upgradeModel } from '../gfx/cache';
import type { Model } from '../gfx/geo';
import { Instance, ModelBatch, composeMatrix } from '../gfx/material';
import { flareKite, parachute, parcel } from '../gfx/models-defences';
import { FACTION_TINT } from '../gfx/palette';
import { createWorldUniforms } from '../gfx/world';

export type IconKey = `u:${UnitType}` | `b:${BuildingType}` | `b:${BuildingType}+${string}` | `n:${NodeType}` | `g:${UpgradeId}` | `s:${SupportId}`;

const SIZE = 144;
/** Rendered portraits survive between missions. */
const cache = new Map<string, string>();

/** ACES filmic curve and sRGB encoding, matching the battlefield. */
function encode(v: number): number {
  const x = Math.max(0, v) * 1.05;
  const t = Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
  return 255 * (t <= 0.0031308 ? t * 12.92 : 1.055 * Math.pow(t, 1 / 2.4) - 0.055);
}

function modelsFor(key: IconKey): Model[] {
  const [kind, type] = key.split(':') as [string, string];
  if (kind === 'u') return [unitModel(type as UnitType)];
  if (kind === 'b') {
    // A building with everything fitted to it: b:hq+annex+mast
    const [base, ...kits] = type.split('+');
    return [buildingModel(base as BuildingType), ...kits.map((id) => upgradeModel(id as UpgradeId))];
  }
  if (kind === 'n') return [nodeModel(type as NodeType)];
  if (kind === 'g') return [upgradeModel(type as UpgradeId), buildingModel(UPGRADE_DEFS[type as UpgradeId].building)];
  return type === 'airmail' ? [cachedModel('fx:parcel', parcel), cachedModel('fx:chute', parachute)] : [cachedModel('fx:kite', flareKite)];
}

/** Photographs the real 3D models for buttons and the selection panel. */
export class IconStudio {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  private readonly target: THREE.WebGLRenderTarget;
  private readonly world = createWorldUniforms(1, 1);

  /** The picture on a phone's home screen is made here, too, at a larger size. */
  constructor(private readonly renderer: THREE.WebGLRenderer, environment: THREE.Texture | null, private readonly size = SIZE) {
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 });
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight('#fff0d8', 3.6);
    key.position.set(-3, 5, 4);
    const rim = new THREE.DirectionalLight('#a8c8ff', 1.4);
    rim.position.set(4, 3, -4);
    this.scene.add(key, rim, new THREE.HemisphereLight('#dfeaf2', '#54603a', 1.3));
    this.world.uHazeRange.value.set(1000, 2000, 0);
  }

  /** `army` gives the same toy in the colour of another army. */
  get(key: IconKey, army?: RivalId): string {
    const id = army ? `${key}~${army}` : key;
    let url = cache.get(id);
    if (!url) cache.set(id, (url = this.shoot(key, army)));
    return url;
  }

  private shoot(key: IconKey, army?: RivalId): string {
    const [kind, type] = key.split(':') as [string, string];
    const ant = kind === 'u' ? type.startsWith('ant') : kind === 'b' && isAntBuilding(type.split('+')[0] as BuildingType);
    const inst = new Instance();
    if (!ant) [inst.r, inst.g, inst.b] = army ? FACTION_TINT[army] : type === 'truck' ? FACTION_TINT.ally : FACTION_TINT.player;
    if (type === 'worker' || type === 'scrapHauler') inst.cargo = 1;
    if (type === 'antWorker') inst.cargo = 3;
    const m = composeMatrix(new THREE.Matrix4(), 0, 0, 0, kind === 'u' ? 0.72 : 0.35);
    const box = new THREE.Box3();
    const batches = modelsFor(key).map((model) => {
      const batch = new ModelBatch(model, this.world, { capacity: 1 });
      batch.begin();
      batch.push(m, inst);
      batch.end();
      this.scene.add(batch.group);
      model.geometry.computeBoundingBox();
      box.union(model.geometry.boundingBox!);
      return batch;
    });

    // Frame the actual bounds; for an upgrade, lean in on the part it adds.
    const c = new THREE.Vector3(0, (box.max.y + box.min.y) / 2, 0);
    if (kind === 'g') c.lerp(batches[0].model.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(m), 0.5);
    const r = Math.max(Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) * 0.44, (box.max.y - box.min.y) * 0.62) * (kind === 'g' ? 0.86 : 1);
    const pitch = kind === 'u' && !ant ? 0.3 : 0.62;
    const d = r / Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.position.set(c.x, c.y + Math.sin(pitch) * d, c.z + Math.cos(pitch) * d);
    this.camera.lookAt(c);
    this.camera.updateMatrixWorld();

    const { renderer, size } = this;
    const before = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    const half = new Uint16Array(size * size * 4);
    renderer.readRenderTargetPixels(this.target, 0, 0, size, size, half);
    renderer.setRenderTarget(before);
    renderer.setClearAlpha(alpha);
    renderer.shadowMap.autoUpdate = shadows;
    for (const batch of batches) {
      this.scene.remove(batch.group);
      batch.dispose();
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d')!;
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const s = ((size - 1 - y) * size + x) * 4;
        const o = (y * size + x) * 4;
        const a = Math.min(1, THREE.DataUtils.fromHalfFloat(half[s + 3]));
        for (let k = 0; k < 3; k++) img.data[o + k] = a > 0 ? encode(THREE.DataUtils.fromHalfFloat(half[s + k])) : 0;
        img.data[o + 3] = a * 255;
      }
    g.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  dispose(): void {
    this.target.dispose();
    this.scene.clear();
  }
}

/** Flat order glyphs, drawn on a 24 x 24 grid in the current text colour. */
const PATHS: Record<string, string> = {
  move: '<path d="M12 3l5 6h-3v5h-4V9H7z"/><path d="M4 16h16v3H4z" opacity=".55"/>',
  attackMove: '<path d="M12 1l5 6h-3v4h-4V7H7z"/><path fill-rule="evenodd" d="M12 12a5 5 0 1 0 .01 0zm0 3a2 2 0 1 1-.01 0z"/><path d="M2 15.800h3.400v2.400H2zM18.600 15.800H22v2.400h-3.400z"/>',
  patrol: '<path d="M7 4L2 8.500 7 13v-3h9V7H7z"/><path d="M17 11l5 4.500-5 4.500v-3H8v-3h9z"/>',
  stop: '<path fill-rule="evenodd" d="M8 3h8l5 5v8l-5 5H8l-5-5V8zm0 7v4h8v-4z"/>',
  hold: '<path fill-rule="evenodd" d="M12 2l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11V5zm-1 5v4H8v2h3v4h2v-4h3v-2h-3V7z"/>',
  openBuild: '<path d="M14.500 2.500l7 7L19 12l-2-2-9 9a2.300 2.300 0 0 1-3-3l9-9-2-2z"/><path d="M3 21.500h18v-2H11z" opacity=".55"/>',
  returnCargo: '<path d="M3 10h18l-2 11H5z" opacity=".6"/><path d="M12 15L7 9h3V3h4v6h3z"/>',
  clear: '<path d="M2 20c1-5 4-8 7-8 2 0 3 2 5 2 1.500 0 3 2 4 6z" opacity=".6"/><path d="M14 3h4l1 9 3 6h-5l-2-6z"/><path d="M4 8.500h6V6l4 4-4 4v-2.500H4z"/>',
  placePad: '<path fill-rule="evenodd" d="M3 14l9-4.500 9 4.500-9 5.500zm6 0l3 1.700 3-1.700-3-1.500z"/><path d="M10.700 2h2.600v4H16l-4 4-4-4h2.700z" opacity=".75"/>',
  placeMine: '<path d="M3 17c0-4 4-6.500 9-6.500s9 2.500 9 6.500l1 2.500H2z"/><path d="M9 8.500h6V11H9zM11 2h2v4h-2zM4.300 4.200l1.500-1.400 2.700 2.900L7 7.100zM19.700 4.200l-1.500-1.400-2.700 2.900L17 7.100z" opacity=".75"/>',
  sweep: '<path d="M5 2h2.600l5 12.500h-2.700z"/><path fill-rule="evenodd" d="M12 13.500c5 0 9 1.800 9 4.200s-4 4.300-9 4.300-9-1.900-9-4.300 4-4.200 9-4.200zm0 2.400c-3 0-5.400.8-5.400 1.800s2.400 1.900 5.400 1.900 5.400-.9 5.400-1.900-2.400-1.800-5.400-1.800z"/><path d="M15 3.500a7 7 0 0 1 5 5l-2 .6a5 5 0 0 0-3.600-3.600z" opacity=".75"/>',
  burst: '<path d="M7 12a3.200 3.200 0 1 1 2-5.700A3.600 3.600 0 0 1 16 7a3 3 0 1 1 1 5.800z"/><path d="M8 15h8l1 7H7z" opacity=".75"/><path d="M11 .500h2V3h-2zM2.700 3.300l1.500-1.400L6 3.700 4.600 5.200zM21.300 3.300l-1.500-1.400L18 3.700l1.400 1.500z" opacity=".75"/>',
  back: '<path d="M10 4l-8 7 8 7v-4h11V8H10z"/>',
  demolish: '<path fill-rule="evenodd" d="M5 8h14l-1 13H6zm3 2l1 9h1.500L10 10zm6 0l-.5 9H15l1-9z"/><path d="M9 3h6l1 2h4v2H4V5h4z"/>',
  plastic: '<path d="M3 9l9-5 9 5-9 5z"/><path d="M3 11v5l8 5v-6zM21 11v5l-8 5v-6z" opacity=".7"/>',
  power: '<path fill-rule="evenodd" d="M9.500 2h5v2.500H17A1.500 1.500 0 0 1 18.500 6v14.500A1.500 1.500 0 0 1 17 22H7a1.500 1.500 0 0 1-1.500-1.500V6A1.500 1.500 0 0 1 7 4.500h2.500zM13 7l-4.500 7h3L11 19l4.500-7h-3z"/>',
  units: '<path d="M4 13c0-6 3-9 8-9s8 3 8 9z"/><path d="M2 14h20v2.500H2z" opacity=".75"/><path d="M8 18h8v2.500H8z" opacity=".5"/>',
  idle: '<path d="M4 12c0-5 3-8 8-8s8 3 8 8zM2 13h20v2.500H2z"/><path d="M6 17h5v1.300L8.500 21H11v1.500H6v-1.300L8.500 18.500H6zM14 17h4v1.200L16 20.500h2V22h-4v-1.200l2-2.300h-2z" opacity=".75"/>',
  clock: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 .01 0zm0 2.500a6.500 6.500 0 1 1-.01 0zM11 7h2v4.500l3 2.500-1.300 1.600L11 12.500z"/>',
  menu: '<path d="M4 5h16v3H4zM4 10.500h16v3H4zM4 16h16v3H4z"/>',
  tick: '<path d="M9.500 18.500L3 12l2.300-2.300 4.200 4.200L18.700 4.700 21 7z"/>',
  cross: '<path d="M6 3.700l6 6 6-6L20.300 6l-6 6 6 6-2.300 2.300-6-6-6 6L3.700 18l6-6-6-6z"/>',
  time: '<path d="M6 2h12v3.500L14 12l4 6.500V22H6v-3.500L10 12 6 5.500z"/>',
  arrow: '<path d="M22 12L10 4v5H2v6h8v5z"/>',
  box: '<path d="M3 3h6v2.500H5.500V9H3zM15 3h6v6h-2.500V5.500H15zM3 15h2.500v3.500H9V21H3zM18.500 15H21v6h-6v-2.500h3.500z"/><path d="M8.500 8.500h7v7h-7z" opacity=".55"/>',
  more: '<circle cx="5" cy="12" r="2.6"/><circle cx="12" cy="12" r="2.6"/><circle cx="19" cy="12" r="2.6"/>',
  add: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  group: '<path d="M12 3.500a3.600 3.600 0 1 0 .01 0z"/><path d="M6 20.500C6 15 8 12.500 12 12.500s6 2.500 6 8z"/><path d="M4.800 7.500a2.500 2.500 0 1 0 .01 0zM19.200 7.500a2.500 2.500 0 1 0 .01 0zM1 18c0-3.400 1.300-5 3.800-5 .5 0 .9.100 1.300.200C4.900 14.500 4.300 16.100 4.200 18zM23 18c0-3.400-1.300-5-3.800-5-.5 0-.9.100-1.300.200 1.200 1.300 1.800 2.900 1.900 4.800z" opacity=".65"/>',
  flag: '<path d="M5 2h2v20H5z"/><path d="M8 3h12l-3 4.500L20 12H8z"/>',
};

export function svg(name: string, cls = 'h-ico'): string {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
}

const LEFT = '<path d="M8 3.300h3.400v6.500H3.800V7.500A4.200 4.200 0 0 1 8 3.300z" fill="#e8641b"/>';
const RIGHT = '<path d="M16 3.300h-3.400v6.500h7.600V7.500A4.200 4.200 0 0 0 16 3.300z" fill="#e8641b"/>';
const WHEEL = '<rect x="10" y="4.500" width="4" height="7" rx="2" fill="#e8641b" stroke="#23261d"/>';
const SLIDE = '<path d="M8 17h8m-2.500-2.500L16 17l-2.500 2.500" stroke="#e8641b" stroke-width="2" fill="none"/>';
const MOUSE: Record<string, string> = { 'Left Click': LEFT, 'Right Click': RIGHT, Drag: LEFT + SLIDE, Wheel: WHEEL, 'Middle Drag': WHEEL + SLIDE };

/** Mouse pictures for tip keycaps; null for ordinary keys. */
export function mouseGlyph(kind: string): string | null {
  if (!MOUSE[kind]) return null;
  const body =
    '<path d="M8 2.500h8a5 5 0 0 1 5 5v9a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6v-9a5 5 0 0 1 5-5z" fill="#f1e9d2" stroke="#23261d" stroke-width="1.600"/><path d="M12 2.500v8M3 10.500h18" stroke="#23261d" stroke-width="1.300" fill="none"/>';
  return `<svg class="h-mouse" viewBox="0 0 24 24" role="img" aria-label="${kind}">${body}${MOUSE[kind]}</svg>`;
}
