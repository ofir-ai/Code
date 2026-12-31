import type { MissionDef } from '../../shared/mission';
import { anthill, at, prop, props, raids, strew, tan, wall } from './kit';

const HILL = anthill(6, 74, [[20, 66], [28, 78]], 6);

const NORTH = [at(43, 3), at(48, 18), at(50, 32), at(50, 42)];
const WEST = [at(6, 36.5), at(18, 44), at(30, 46), at(44, 48)];
const EAST = [at(96, 38), at(82, 44), at(70, 46), at(56, 48)];

/**
 * The sandcastle, three gates and nobody coming to help before supper. First
 * hold the walls, then walk out and take the siege guns apart.
 */
export const mission40: MissionDef = {
  id: 40,
  title: 'Sandcastle',
  focus: 'Siege',
  briefing: {
    situation:
      'We took the sandcastle on Friday. On Saturday Colonel Umber took everything around it. Three gates, four walls, one flag on the keep, and at every horizon a tan line with springs, wheels and time on its hands. Relief is on the way. Relief is also two inches tall and has to come around the house.',
    orders: [
      'Hold the castle and the flag on the keep until relief arrives.',
      'Then go out and destroy the three siege towers.',
    ],
    advice: [
      'One gate, one bunker, one Hauler behind it. That is the whole secret of castles.',
      'Corkers for the west gate, where the ground is hard and the tanks come through.',
      'Thumpers inside the walls reach well over them. Let a tower see for them.',
    ],
  },
  debrief:
    'The siege towers lie in the sand and the flag is still on the keep, with four holes in it. The relief column was very sorry to be late. Somebody had left a flip-flop in the way. The castle will stand until the next rain, and so will we.',
  map: {
    width: 100,
    height: 88,
    seed: 140,
    base: 'sand',
    backdrop: 'fence',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 50, y: 52, r: 17, rough: 0.6 },
      { surface: 'stone', shape: 'rect', x: 0, y: 36, w: 28, h: 13, rough: 1 },
      { surface: 'lawn', shape: 'rect', x: 0, y: 0, w: 100, h: 7, rough: 1.4 },
      { surface: 'wood', shape: 'rect', x: 0, y: 84, w: 100, h: 4, rough: 0 },
      { surface: 'mud', shape: 'circle', x: 78, y: 62, r: 5, rough: 1.6 },
      { surface: 'mud', shape: 'circle', x: 32, y: 22, r: 5, rough: 1.6 },
      { surface: 'tallgrass', shape: 'circle', x: 88, y: 16, r: 6, rough: 2 },
    ],
    hills: [{ x: 50, y: 52, r: 24, height: 1.1, plateau: 0.8 }, { x: 16, y: 20, r: 10, height: 1 }, { x: 86, y: 30, r: 9, height: 1 }, { x: 72, y: 76, r: 8, height: 0.8 }],
    hoses: [],
    props: [
      // The walls, with gates in the north, west and east.
      ...wall('blockWall', 33, 36, 45, 36, 2, 4), ...wall('blockWall', 55, 36, 67, 36, 2, 4),
      ...wall('blockWall', 33, 37, 33, 42, 2, 4), ...wall('blockWall', 33, 51, 33, 68, 2, 4),
      ...wall('blockWall', 67, 37, 67, 42, 2, 4), ...wall('blockWall', 67, 51, 67, 68, 2, 4),
      ...wall('blockWall', 34, 68, 66, 68, 2, 4),
      prop('blockTower', 45.2, 33.6), prop('blockTower', 54.8, 33.6), prop('blockTower', 30.6, 42.4), prop('blockTower', 30.6, 50.6), prop('blockTower', 69.4, 42.4), prop('blockTower', 69.4, 50.6),
      prop('bucket', 24, 30, { variant: 0 }), prop('bucket', 80, 54, { variant: 1 }),
      prop('trowel', 60, 24, { rot: 0.6 }),
      prop('slipper', 90, 72, { rot: 0.4, variant: 1 }),
      prop('ball', 14, 58, { variant: 1 }),
      prop('rake', 62, 78, { rot: 0.08 }),
      prop('wateringCan', 38, 14, { rot: 0.4 }),
      ...props('rock', [[22, 52], [40, 26], [74, 32], [82, 70], [44, 78], [66, 14], [10, 30], [92, 50]]),
      ...props('brick', [[26, 38, 0.3], [76, 40, 1.3], [56, 27, 0.2]]),
      ...props('marble', [[36, 74], [70, 58], [20, 14], [84, 8]]),
      ...props('eggshell', [[28, 60], [74, 22]]),
      ...strew(['twig', 'leaf', 'bottleCap'], 401, 2, 8, 96, 74, 60),
      ...strew(['clover', 'daisy', 'grassTuft'], 402, 2, 1, 96, 5, 30),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'dozer', 'tank', 'buggy', 'halftrack', 'mortar'],
    upgrades: ['locker', 'annex', 'gearworks', 'mast'],
    support: ['airmail', 'flare'],
    unitCap: 70,
    lighting: 'afternoon',
  },
  start: {
    plastic: 900,
    power: 140,
    camera: at(50, 50),
    units: [
      { unit: 'worker', x: 48, y: 64, count: 8 },
      { unit: 'trooper', x: 50, y: 42, count: 5 },
      { unit: 'trooper', x: 39, y: 46, count: 4 },
      { unit: 'trooper', x: 61, y: 46, count: 4 },
      { unit: 'rocketeer', x: 41, y: 48, count: 2 },
      { unit: 'gunner', x: 52, y: 40, count: 2 },
      { unit: 'medic', x: 50, y: 47, count: 2 },
      { unit: 'trooper', x: 88, y: 77, count: 3, stranded: true, tag: 'beach' }, { unit: 'thumper', x: 91, y: 78, count: 2, stranded: true, tag: 'beach' },
      tan('trooper', 84, 70, 3, 5, { facing: 1 }),
      tan('trooper', 52, 11, 4, 5, { facing: 1.6 }), tan('gunner', 46, 10, 2, 4, { facing: 1.6 }),
      tan('trooper', 10, 44, 4, 5, { facing: 0 }), tan('rocketeer', 9, 40, 2, 4, { facing: 0 }),
      tan('trooper', 90, 41, 4, 5), tan('gunner', 91, 37, 2, 4),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 48, ty: 56, upgrades: ['annex'] },
      { building: 'outpost', tx: 49, ty: 49, tag: 'keep' },
      { building: 'barracks', tx: 41, ty: 55, upgrades: ['locker'] },
      { building: 'power', tx: 56, ty: 54 }, { building: 'power', tx: 59, ty: 54 },
      { building: 'gunnest', tx: 46, ty: 38 }, { building: 'gunnest', tx: 35, ty: 48 }, { building: 'gunnest', tx: 63, ty: 48 },
      { building: 'tower', tx: 49, ty: 6, faction: 'tan', tag: 'siege' }, { building: 'gunnest', tx: 54, ty: 8, faction: 'tan' },
      { building: 'tower', tx: 5, ty: 42, faction: 'tan', tag: 'siege' }, { building: 'gunnest', tx: 8, ty: 46, faction: 'tan' },
      { building: 'tower', tx: 93, ty: 38, faction: 'tan', tag: 'siege' }, { building: 'gunnest', tx: 89, ty: 34, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyCastle', x: 40, y: 63, amount: 4200 },
      { node: 'toyTruck', x: 59, y: 63, amount: 3200 },
      { node: 'batteryPack', x: 62, y: 58, amount: 1800 },
      ...HILL.nodes,
    ],
  },
  zones: [],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'hold', kind: 'survive', seconds: 460, text: 'Hold the castle until relief arrives', hint: 'North, west, east. When one gate is quiet, its squad has time to help the next one.' },
    { id: 'siege', kind: 'destroy', tag: 'siege', count: 3, text: 'Destroy the three siege towers', after: ['hold'], hint: 'One straight ahead of every gate. Take the relief column along.', markers: [at(50, 7), at(6, 43), at(94, 39)] },
    { id: 'beach', kind: 'rescue', tag: 'beach', count: 5, optional: true, text: 'Fetch the five soldiers by the flip-flop', hint: 'South-east, outside the walls. Two of them carry Thumpers.' },
  ],
  fail: [
    { kind: 'noHq', finished: true, reason: 'The castle has a new owner, and he is already changing the curtains.' },
    { kind: 'buildingLost', tag: 'keep', reason: 'The flag on the keep has come down.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Three gates. I count three gates and roughly all of them. Put something heavy into every door, please, and somebody with glue behind it.' }] },
    { id: 'umber', when: { kind: 'time', at: 30 }, do: [{ kind: 'message', speaker: 'rival', text: 'A castle made of sand, Resin. I only need to wait for the wind. But I am not good at waiting.', tone: 'warning' }] },
    ...raids('siege', [70, 115, 160, 205, 250, 290, 330, 370, 405, 435], (i) => {
      const [a, b] = [[NORTH, EAST], [WEST, NORTH], [EAST, WEST]][i % 3];
      return [
        { units: [['trooper', 4 + Math.ceil(i * 0.7)], ['gunner', i > 1 ? 1 + Math.floor(i / 4) : 0], ['tank', a === WEST ? 1 + Math.floor(i / 4) : i > 6 ? 1 : 0], ['medic', i > 3 ? 1 : 0]], path: a, text: ['North gate! They are running!', 'West gate, and that is a tank!', 'East now. They are trying the doors one after the other.', '', '', 'Two gates at the same time. Of course.', '', 'All the drums at once. This is the big one!'][i] || undefined },
        ...(i >= 4 ? [{ units: [['trooper', 3 + Math.floor(i / 2)], ['rocketeer', i > 6 ? 2 : 1], ['lobber', i > 7 ? 2 : 0]] as ['trooper' | 'rocketeer' | 'lobber', number][], path: b }] : []),
      ];
    }),
    { id: 'half', when: { kind: 'time', at: 235 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Halfway. The ants down in the corner have started a castle of their own. It is better than ours.' }, { kind: 'grant', plastic: 250 }] },
    {
      id: 'relief', when: { kind: 'objective', id: 'hold', delay: 1 },
      do: [
        { kind: 'spawnUnits', units: [
          { unit: 'tank', x: 50, y: 82, count: 3 }, { unit: 'halftrack', x: 58, y: 81, count: 2 }, { unit: 'trooper', x: 42, y: 81, count: 8 }, { unit: 'rocketeer', x: 64, y: 81, count: 3 }, { unit: 'medic', x: 38, y: 81, count: 2 },
        ] },
        { kind: 'grant', plastic: 300, power: 60 },
        { kind: 'message', speaker: 'field', text: 'Lieutenant Mold with three tanks, two half-tracks and an apology! We are behind the south wall. Which way to the people who have been bothering you?', tone: 'success' },
        { kind: 'ping', x: 50, y: 82, moveCamera: true },
      ],
    },
  ],
  tips: [
    { id: 'bunker', text: 'A Snap-Lid Bunker holds soldiers behind a lid. In a gate it stops a whole column.', when: { kind: 'time', at: 8 }, until: { kind: 'seconds', seconds: 16 } },
  ],
  parTime: 780,
};
