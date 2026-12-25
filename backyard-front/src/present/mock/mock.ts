import type { BuildingType, NodeType, UnitType } from '../../shared/types';
import { BUILDING_DEFS, NODE_DEFS, UNIT_DEFS } from '../../shared/catalog';
import { BUILDING_MODELS, NODE_MODELS } from '../gfx/models-buildings';
import { buildProp, propSize } from '../gfx/models-props';
import { UPGRADE_MODELS, flareKite, paperPlane, parachute, parcel, stickerPad, towerLink } from '../gfx/models-defences';
import { skySpitter } from '../gfx/models-ants';
import { mower } from '../gfx/models-mower';
import { vacuum } from '../gfx/models-vacuum';
import { UNIT_MODELS } from '../gfx/models-units';
import { PROP_DEFS, type PropKind } from '../../shared/terrain';
import type { Model } from '../gfx/geo';
import type { Lighting } from '../gfx/stage';
import { corkModel, mineModel } from '../gfx/models-soldiers';
import { showSheet, type SheetItem } from './sheet';
import { showLamps } from './lamp-test';

/**
 * Dev-only page: /src/present/mock/index.html?scene=units|buildings|kits|props|lamps
 * Not part of the production build.
 */
const q = new URLSearchParams(location.search);
const host = document.getElementById('app')!;
const light = (q.get('light') ?? 'morning') as Lighting;
const only = q.get('only')?.split(',');
const zoom = Number(q.get('zoom') ?? 1);
const scene = q.get('scene') ?? 'units';

if (scene === 'units') {
  const items: SheetItem[] = (Object.keys(UNIT_MODELS) as UnitType[])
    .filter((t) => !only || only.includes(t))
    .map((t) => ({
      label: UNIT_DEFS[t].name,
      model: UNIT_MODELS[t](),
      size: 2.6,
      setup: (i) => {
        if (t.startsWith('ant')) i.r = i.g = i.b = 1;
        i.cargo = t === 'worker' || t === 'scrapHauler' ? Number(q.get('cargo') ?? 1) : t === 'antWorker' ? 3 : 0;
        i.walk = Number(q.get('walk') ?? 0);
        i.walkPhase = 1.2;
        i.action = Number(q.get('action') ?? 0);
        i.melt = Number(q.get('melt') ?? 0);
      },
    }));
  showSheet(host, items, light, Number(q.get('cols') ?? 5), zoom);
}

if (scene === 'buildings') {
  const items: SheetItem[] = [
    ...(Object.keys(BUILDING_MODELS) as BuildingType[]).map((t): SheetItem => ({
      label: BUILDING_DEFS[t].name,
      model: BUILDING_MODELS[t](),
      size: 5.2,
      facing: 0,
      setup: (i) => {
        i.damage = Number(q.get('damage') ?? 0);
        i.build = Number(q.get('build') ?? 1);
        i.action = Number(q.get('action') ?? 0);
      },
    })),
    ...(Object.keys(NODE_MODELS) as NodeType[]).map((t): SheetItem => ({ label: NODE_DEFS[t].name, model: NODE_MODELS[t](), size: 5.2, facing: 0 })),
  ].filter((i) => !only || only.some((o) => i.label.toLowerCase().includes(o)));
  showSheet(host, items, light, Number(q.get('cols') ?? 6), zoom);
}

// Upgrade kits on their own, next to the small loose pieces.
if (scene === 'kits') {
  const small: Record<string, () => Model> = { mine: mineModel, cork: corkModel, pad: stickerPad, plane: paperPlane, parcel, parachute, kite: flareKite, link: towerLink, skySpitter, mower, vacuum };
  const items = [...Object.entries(UPGRADE_MODELS), ...Object.entries(small)].filter(([k]) => !only || only.includes(k));
  showSheet(host, items.map(([k, make]): SheetItem => ({ label: k, model: make(), size: k === 'mower' ? 14 : k === 'vacuum' ? 11 : 4.4, facing: 0 })), light, Number(q.get('cols') ?? 5), zoom);
}

if (scene === 'props') {
  const items: SheetItem[] = (Object.keys(PROP_DEFS) as PropKind[])
    .filter((k) => !only || only.includes(k))
    .map((kind) => {
      const def = { kind, x: 0, y: 0, variant: Number(q.get('v') ?? 0) };
      const s = propSize(def);
      return { label: kind, model: buildProp(def), size: Math.max(s.w, s.h) + 1.5, facing: 0 };
    });
  showSheet(host, items, light, Number(q.get('cols') ?? 6), zoom);
}

// ?scene=lamps&n=10&quality=low: n lit structures packed into one base.
if (scene === 'lamps') showLamps(host, Number(q.get('n') ?? 4), (q.get('quality') ?? 'high') as 'low' | 'high', (q.get('light') ?? 'night') as Lighting);
