import type { ConvoyDef, MissionDef } from '../../shared/mission';
import { at, prop, props, strew } from './kit';

/** The road the trucks follow: a long S between the two arms of the hose. */
const ROAD = [at(17, 65), at(34, 66), at(54, 64), at(74, 65), at(84, 58), at(85, 46), at(76, 39), at(56, 38), at(36, 40), at(20, 37), at(13, 27), at(17, 15), at(34, 12), at(54, 13), at(74, 12), at(86, 13)];
const convoy = (lead: number): ConvoyDef => ({ path: [at(17 - lead, 65), ...ROAD.slice(1, -1), at(86 - lead * 0.7, 13)], escortRadius: 10, haltRadius: 6.5 });

/**
 * One garden hose, laid in a great S, turns the lawn into a single winding
 * road. No base: what you bring is what you have.
 */
export const mission04: MissionDef = {
  id: 4,
  title: 'The Garden Hose',
  focus: 'Escort',
  briefing: {
    situation:
      'The outpost by the garden tap is out of spare parts. Three Supply Trucks are ready to roll, and the only road runs along the garden hose, right through ant country.',
    orders: [
      'Sweep the first stretch while the trucks are loaded, then escort them along the hose.',
      'Bring at least two of the three trucks to the outpost.',
    ],
    advice: [
      'Trucks roll only while soldiers are close by, and stop when ants are near.',
      'Expect trouble at the hose bend and again at the puddle. Fight ahead of the trucks, not on top of them.',
      'Patchers heal the squad. Keep them behind the rifles.',
    ],
  },
  debrief:
    'The outpost has its spare parts, including four left arms and a trombone. Nobody ordered the trombone. It is popular.',
  map: {
    width: 98,
    height: 78,
    seed: 44,
    base: 'lawn',
    backdrop: 'house',
    patches: [
      { surface: 'dirt', shape: 'path', points: ROAD, width: 5, rough: 0.7 },
      { surface: 'patio', shape: 'rect', x: 78, y: 0, w: 20, h: 22, rough: 0 },
      { surface: 'mud', shape: 'circle', x: 27, y: 41, r: 7, rough: 1.5 },
      { surface: 'water', shape: 'circle', x: 29, y: 45.5, r: 4, rough: 0.9 },
      { surface: 'tallgrass', shape: 'circle', x: 60, y: 45, r: 5, rough: 1.5 },
      { surface: 'tallgrass', shape: 'circle', x: 46, y: 58, r: 4.5, rough: 1.5 },
      { surface: 'tallgrass', shape: 'circle', x: 6, y: 16, r: 6, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 92, y: 36, r: 5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 11, y: 65, r: 7, rough: 1.2 },
    ],
    hills: [
      { x: 60, y: 24, r: 7, height: 0.7 },
      { x: 40, y: 72, r: 8, height: 0.8 },
      { x: 92, y: 66, r: 9, height: 1.2 },
      { x: 6, y: 44, r: 8, height: 1 },
    ],
    hoses: [
      { points: [at(0, 52), at(16, 54), at(36, 52), at(56, 53), at(72, 51)], color: 'green' },
      { points: [at(98, 25), at(80, 27), at(60, 25), at(42, 27), at(28, 25.5)], color: 'green' },
    ],
    props: [
      prop('wateringCan', 92, 74, { rot: -0.5 }),
      prop('bowl', 41, 19, { variant: 1 }),
      prop('ball', 66, 71.5, { variant: 2 }),
      prop('boot', 48, 45.5, { rot: 0.2 }),
      prop('sprinkler', 71, 19),
      ...props('rock', [[78, 52], [91, 50], [24, 32], [7, 30], [58, 59]]),
      ...props('toyBlock', [[78, 60, 0.4], [68, 34, 0.2], [30, 34, -0.3], [21, 21, 0.6]]),
      prop('log', 90, 57, { rot: 1.2, w: 5 }),
      ...props('pebble', [[24, 60], [40, 61], [64, 60], [50, 34], [44, 9], [62, 8]]),
      ...props('pinecone', [[53, 70], [84, 33], [28, 8]]),
      prop('brick', 80, 7, { rot: 1.57 }),
      prop('brick', 80, 18.5, { rot: 1.57 }),
      ...strew(['clover', 'daisy', 'grassTuft'], 41, 2, 54, 92, 22, 30),
      ...strew(['clover', 'leaf', 'grassTuft', 'daisy'], 42, 2, 28, 94, 22, 28),
      ...strew(['clover', 'petal', 'grassTuft'], 43, 2, 2, 74, 22, 24),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 30, lighting: 'afternoon' },
  start: {
    plastic: 0,
    power: 0,
    camera: at(18, 64),
    units: [
      { unit: 'trooper', x: 20, y: 61.5, count: 8, tag: 'escort' },
      { unit: 'medic', x: 15, y: 61, count: 2, tag: 'escort' },
      { unit: 'lobber', x: 24, y: 61, count: 2, tag: 'escort' },
      { unit: 'scout', x: 25, y: 67, tag: 'escort' },
      // Loose ants on the road.
      { unit: 'antSoldier', x: 48, y: 65, count: 4, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 70, y: 62, count: 3, guard: { radius: 6 } },
      { unit: 'antSpitter', x: 72, y: 67, count: 2, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 83, y: 50, count: 6, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 86, y: 45, count: 2, guard: { radius: 8 } },
      { unit: 'antSoldier', x: 58, y: 38, count: 4, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 33, y: 38, count: 6, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 21, y: 40, count: 3, guard: { radius: 8 } },
      { unit: 'antScout', x: 56, y: 38, count: 2, patrol: [at(68, 38), at(44, 39)] },
      { unit: 'antSoldier', x: 14, y: 22, count: 4, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 50, y: 13, count: 4, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 66, y: 13, count: 3, guard: { radius: 7 } },
      { unit: 'antMajor', x: 68, y: 12, guard: { radius: 7 } },
      // Cut off since last week; they join when found.
      { unit: 'trooper', x: 73, y: 43, count: 3, stranded: true, tag: 'patrol' },
      { unit: 'medic', x: 75, y: 45, stranded: true, tag: 'patrol' },
      { unit: 'trooper', x: 82, y: 9, count: 3, faction: 'ally', tag: 'garrison' },
    ],
    buildings: [{ building: 'outpost', tx: 89, ty: 7, faction: 'ally', tag: 'outpost' }],
    nodes: [
      { node: 'crumbs', x: 62, y: 33, amount: 120 },
      { node: 'crumbs', x: 93, y: 44, amount: 120 },
    ],
  },
  zones: [
    { id: 'bend', label: 'Hose bend', x: 83, y: 52, radius: 7 },
    { id: 'puddle', label: 'The puddle', x: 27, y: 38.5, radius: 7 },
    { id: 'outpost', label: 'Outpost', x: 87, y: 13, radius: 5 },
    { id: 'last-leg', label: 'Last leg', x: 36, y: 13, radius: 6, visible: false },
  ],
  ants: {
    waves: [
      // Nobody waits forever: a stalled convoy gets found.
      { id: 'stragglers', label: 'Road hunters', at: 270, warning: 25, from: at(96, 62), units: { antSoldier: 6 }, via: [at(60, 65)], target: { tag: 'convoy' }, repeat: { every: 75, growth: 1.4, times: 4 } },
      { id: 'bend', label: 'Bend ambush', warning: 10, from: at(96, 40), units: { antSoldier: 6 }, target: { tag: 'convoy' } },
      { id: 'puddle', label: 'Puddle ambush', warning: 12, major: true, from: at(2, 36), units: { antSoldier: 7, antSpitter: 2 }, target: { tag: 'convoy' } },
      { id: 'tail', label: 'Last chance', warning: 12, from: at(56, 2), units: { antSoldier: 5, antSpitter: 1 }, target: { tag: 'convoy' } },
    ],
  },
  objectives: [
    { id: 'convoy', kind: 'escort', tag: 'convoy', count: 2, text: 'Bring two Supply Trucks to the outpost', hint: 'Keep soldiers near every truck, the last one too, and send the rest ahead.' },
    { id: 'patrol', kind: 'rescue', tag: 'patrol', count: 4, optional: true, text: 'Pick up the lost patrol past the bend', hint: 'They dug in where the hose turns back west.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'convoy', minAlive: 2, reason: 'Two trucks are wrecked. One truckload is not enough to keep the outpost standing.' },
    { kind: 'noUnits', reason: 'The whole escort is gone. The trucks are not going anywhere without it.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'Mold here, at the outpost. We are down to one screwdriver and it is a spoon. Bring those trucks.' }] },
    { id: 'clear-first', when: { kind: 'time', at: 10 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Still loading the trucks. Go ahead and sweep the first stretch of road. We roll in half a minute.' }] },
    {
      id: 'roll', when: { kind: 'time', at: 45 },
      do: [
        {
          kind: 'spawnUnits',
          units: [
            { unit: 'truck', x: 17, y: 65, faction: 'ally', tag: 'convoy', facing: 0, convoy: convoy(0) },
            { unit: 'truck', x: 13.5, y: 65, faction: 'ally', tag: 'convoy', facing: 0, convoy: convoy(3.5) },
            { unit: 'truck', x: 10, y: 65, faction: 'ally', tag: 'convoy', facing: 0, convoy: convoy(7) },
          ],
        },
        { kind: 'ping', x: 14, y: 65 },
        { kind: 'message', speaker: 'engineer', text: 'Trucks are rolling. My drivers are brave, but not stupid: no escort, no driving. Ants ahead, no driving either.' },
      ],
    },
    {
      id: 'bend', when: { kind: 'zoneEntered', zone: 'bend', by: 'ally' },
      do: [
        { kind: 'startWave', wave: 'bend' },
        { kind: 'message', speaker: 'scout', text: 'More of them, coming in from the east along the fence. Circle the trucks!', tone: 'warning' },
        { kind: 'ping', x: 92, y: 44, tone: 'warning' },
      ],
    },
    { id: 'patrol', when: { kind: 'rescued', tag: 'patrol' }, do: [{ kind: 'message', speaker: 'scout', text: 'Look who it is. The patrol has been living on clover and spite. They are with us now.', tone: 'success' }] },
    {
      id: 'puddle', when: { kind: 'zoneEntered', zone: 'puddle', by: 'ally' },
      do: [
        { kind: 'startWave', wave: 'puddle' },
        { kind: 'message', speaker: 'scout', text: 'Movement in the west, a lot of it. They waited for the trucks to reach the mud.', tone: 'warning' },
        { kind: 'ping', x: 6, y: 36, tone: 'warning' },
      ],
    },
    {
      id: 'tail', when: { kind: 'zoneEntered', zone: 'last-leg', by: 'ally' },
      do: [
        { kind: 'startWave', wave: 'tail' },
        { kind: 'message', speaker: 'field', text: 'I can see your dust. I can also see six ants north of the road. Finish this and there is tea.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'follow', text: 'Right-click a truck with soldiers selected to make them follow and guard it.', keys: ['Right Click'], when: { kind: 'time', at: 48 }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'split', text: 'Make two groups: one that clears the road, one that stays with the trucks.', keys: ['Shift', '1'], when: { kind: 'time', at: 14 }, until: { kind: 'uiEvent', event: 'groupAssigned' } },
  ],
  parTime: 420,
};
