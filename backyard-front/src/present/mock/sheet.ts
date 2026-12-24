import * as THREE from 'three';
import type { Model } from '../gfx/geo';
import { Instance, ModelBatch, composeMatrix } from '../gfx/material';
import { FACTION_TINT } from '../gfx/palette';
import { Stage, type Lighting } from '../gfx/stage';
import { createWorldUniforms } from '../gfx/world';

export interface SheetItem {
  label: string;
  model: Model;
  /** Tiles of floor space. */
  size: number;
  setup?: (i: Instance) => void;
  facing?: number;
}

/** Lines models up on a plain floor and labels them, for visual review. */
export function showSheet(host: HTMLElement, items: SheetItem[], lighting: Lighting, columns: number, zoom = 1): void {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%;display:block';
  host.append(canvas);
  const world = createWorldUniforms(100, 100);
  const stage = new Stage(canvas, world, 'high', lighting);
  stage.resize(innerWidth, innerHeight);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#6f8747', roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  stage.scene.add(floor);
  const cell = Math.max(...items.map((i) => i.size));
  const rows = Math.ceil(items.length / columns);
  const m = new THREE.Matrix4();
  const places: { x: number; z: number; label: string }[] = [];
  items.forEach((item, k) => {
    const x = (k % columns) * cell;
    const z = Math.floor(k / columns) * cell * 1.1;
    const batch = new ModelBatch(item.model, world, { capacity: 1 });
    const inst = new Instance();
    [inst.r, inst.g, inst.b] = FACTION_TINT.player;
    item.setup?.(inst);
    batch.begin();
    batch.push(composeMatrix(m, x, 0, z, item.facing ?? Math.PI * 0.3), inst);
    batch.end();
    stage.scene.add(batch.group);
    places.push({ x, z, label: `${item.label} (${item.model.geometry.getAttribute('position').count}v)` });
  });
  const w = columns * cell;
  const cx = w / 2 - cell / 2;
  const cz = ((rows - 1) * cell * 1.1) / 2;
  const cam = stage.camera;
  const pitch = (55 * Math.PI) / 180;
  const dist = (Math.max(w / cam.aspect, rows * cell * 1.1 * 0.95) / 2 / Math.tan((cam.fov * Math.PI) / 360)) / zoom;
  cam.position.set(cx, Math.sin(pitch) * dist, cz + Math.cos(pitch) * dist);
  cam.far = 600;
  cam.updateProjectionMatrix();
  cam.lookAt(cx, 0, cz);
  cam.updateMatrixWorld();
  stage.fitShadow(cx, 0, cz, Math.max(w, rows * cell) * 0.75);
  world.uHazeRange.value.set(1000, 2000, 0);
  stage.render();
  const v = new THREE.Vector3();
  for (const p of places) {
    v.set(p.x, 0, p.z + cell * 0.42).project(cam);
    const d = document.createElement('div');
    d.textContent = p.label;
    d.style.cssText = `position:fixed;left:${((v.x + 1) / 2) * innerWidth}px;top:${((1 - v.y) / 2) * innerHeight}px;transform:translate(-50%,-50%);font:12px sans-serif;color:#fff;background:#0008;padding:1px 4px`;
    host.append(d);
  }
  document.body.dataset.ready = '1';
}
