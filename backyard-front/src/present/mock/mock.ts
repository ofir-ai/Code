import type { BuildingType, NodeType, UnitType } from '../../shared/types';
import { BUILDING_DEFS, NODE_DEFS, UNIT_DEFS } from '../../shared/catalog';
import { BUILDING_MODELS, NODE_MODELS } from '../gfx/models-buildings';
import { buildProp, propSize } from '../gfx/models-props';
import { UNIT_MODELS } from '../gfx/models-units';
import { PROP_DEFS, type PropKind } from '../../shared/terrain';
import type { Lighting } from '../gfx/stage';
import { showSheet, type SheetItem } from './sheet';
import { showLamps } from './lamp-test';

/**
 * Dev-only page: /src/present/mock/index.html?scene=units|buildings|props|battle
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
        i.cargo = t === 'worker' ? Number(q.get('cargo') ?? 1) : t === 'antWorker' ? 3 : 0;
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
      },
    })),
    ...(Object.keys(NODE_MODELS) as NodeType[]).map((t): SheetItem => ({ label: NODE_DEFS[t].name, model: NODE_MODELS[t](), size: 5.2, facing: 0 })),
  ].filter((i) => !only || only.some((o) => i.label.toLowerCase().includes(o)));
  showSheet(host, items, light, Number(q.get('cols') ?? 6), zoom);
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
