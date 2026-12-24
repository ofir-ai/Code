import type * as THREE from 'three';
import type { GameEvent } from '../../shared/events';
import type { GameSession, UiEvent } from '../../shared/mission';
import type { Settings } from '../../shared/save';
import type { SoundName } from '../audio/audio';
import type { EntityView } from '../gfx/entities';
import type { Actions } from '../input/actions';
import type { CameraRig } from '../input/camera';
import type { Point, ScreenBox, Selection } from '../input/selection';
import '../hud.css';

export interface HudContext {
  readonly session: GameSession;
  readonly selection: Selection;
  readonly actions: Actions;
  readonly rig: CameraRig;
  readonly entities: EntityView;
  readonly corners: readonly Point[];
  readonly renderer: THREE.WebGLRenderer;
  settings(): Settings;
  project(x: number, h: number, y: number, out: Point): Point;
  ground(x: number, y: number): number;
  sound(name: SoundName): void;
  uiEvent(e: UiEvent): void;
  pauseRequested(): void;
}

export class Hud {
  private readonly root = document.createElement('div');
  private readonly band = document.createElement('div');
  constructor(host: HTMLElement, readonly ctx: HudContext) {
    this.root.className = 'hud';
    this.band.className = 'hud-band';
    this.root.append(this.band);
    host.append(this.root);
  }
  toast(message: string, tone: 'error' | 'info' = 'error'): void { console.info(tone, message); }
  placement(_mouse: Point | null, _ok: boolean, _reason: string | null, _count: number): void {}
  update(_dt: number, _paused: boolean, _events: readonly GameEvent[], band: ScreenBox | null, _mouse: Point): void {
    this.band.style.display = band ? 'block' : 'none';
    if (band) Object.assign(this.band.style, { left: `${band.x0}px`, top: `${band.y0}px`, width: `${band.x1 - band.x0}px`, height: `${band.y1 - band.y0}px` });
  }
  dispose(): void { this.root.remove(); }
}
