import type { MissionDef } from '../../shared/mission';

/** Skeleton version of Mission 1; replaced by the campaign workstream. */
export const mission01: MissionDef = {
  id: 1,
  title: 'Sandbox Outpost',
  focus: 'First steps',
  briefing: { situation: 'We landed in the old sandbox.', orders: ['Gather plastic', 'Build a Depot', 'Repel the ants'], advice: ['Drag a box to select several soldiers.'] },
  debrief: 'The sandbox is ours.',
  map: {
    width: 64, height: 56, seed: 11, base: 'lawn', backdrop: 'fence',
    patches: [{ surface: 'sand', shape: 'circle', x: 24, y: 32, r: 17 }],
    hills: [{ x: 48, y: 12, r: 10, height: 1.4 }],
    hoses: [],
    props: [{ kind: 'bucket', x: 34, y: 24 }, { kind: 'toyBlock', x: 30, y: 38 }, { kind: 'rock', x: 14, y: 22 }],
  },
  rules: { buildings: ['depot'], units: ['worker'], unitCap: 20, lighting: 'morning' },
  start: {
    plastic: 100, power: 0, camera: { x: 20, y: 34 },
    units: [{ unit: 'worker', x: 21, y: 37, count: 2 }, { unit: 'trooper', x: 24, y: 34, count: 4 }],
    buildings: [{ building: 'hq', tx: 16, ty: 32 }],
    nodes: [{ node: 'toyTruck', x: 28, y: 30, amount: 800 }],
  },
  zones: [], ants: { waves: [] },
  objectives: [{ id: 'gather', kind: 'collect', resource: 'plastic', amount: 150, text: 'Gather 150 plastic' }],
  fail: [{ kind: 'noHq', reason: 'The Command Post was destroyed.' }],
  triggers: [], parTime: 300,
};
