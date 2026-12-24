import type { MissionDef } from '../../shared/mission';
import { DEFAULT_SETTINGS } from '../../shared/save';
import type { BuildingType } from '../../shared/types';
import type { Lighting } from '../gfx/stage';
import { stillBuilding, stillSession, stillUnit } from '../still';
import { BattleView } from '../view';

/** A paved base with `n` light sources close together, to judge exposure. */
export function showLamps(host: HTMLElement, n: number, quality: 'low' | 'high', lighting: Lighting): void {
  const order: BuildingType[] = ['lightpost', 'power', 'lightpost', 'hq', 'lightpost', 'power', 'zapper', 'lightpost', 'barracks', 'workshop'];
  const spots = [[31, 24], [27, 21], [24, 26], [27, 25], [35, 27], [33, 20], [32, 28], [22, 20], [22, 23], [35, 22]];
  const buildings = order.slice(0, n).map((t, i) => stillBuilding(t, spots[i][0], spots[i][1]));
  const units = [[29, 23], [30, 26], [26, 30], [34, 25], [20, 26]].map(([x, y]) => stillUnit({ type: 'trooper', x, y }));
  const base = stillSession(
    {
      map: {
        width: 60, height: 50, seed: 3, base: 'lawn', backdrop: 'patio', hills: [], hoses: [], props: [],
        patches: [{ surface: 'patio', shape: 'rect', x: 16, y: 14, w: 28, h: 22, rough: 0 }, { surface: 'wood', shape: 'rect', x: 24, y: 20, w: 12, h: 10, rough: 0 }],
      },
    },
    units, buildings,
  );
  const mission = { ...base.mission, id: 0, rules: { buildings: [], units: [], unitCap: 0, lighting }, start: { camera: { x: 29, y: 26 } } } as unknown as MissionDef;
  const session = { ...base, mission, runtime: { objectives: [], tip: null, outcome: 'playing', reason: '', update: () => [], uiEvent() {}, dismissTip() {} } } as typeof base;
  const view = new BattleView(host, session, { settings: { ...DEFAULT_SETTINGS, quality, edgeScroll: false }, onPauseRequested() {}, onUiEvent() {} });
  for (let i = 0; i < 4; i++) view.frame(0.05, 1, [], false);
  (host.querySelector('.hud') as HTMLElement).style.display = 'none';
  document.body.dataset.ready = '1';
}
