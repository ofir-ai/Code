import type { MissionDef } from '../../shared/mission';
import { anthill, at, prop, props, raids, strew, tan, wall } from './kit';

const HILL = anthill(86, 74, [[66, 74], [100, 64]], 6);

const SOUTH = [at(114, 68), at(92, 70), at(58, 76), at(34, 74), at(20, 67)];
const NORTH = [at(70, 3), at(40, 7), at(20, 26), at(13, 44), at(14, 58)];

/** The pool lies in a hollow; only the island in the middle stays dry. */
const POOL = { x: 60, y: 41 };

/**
 * The paddling pool. The Tan post sits on the island, out of reach of anybody
 * who cannot fly, until both pumps on the shore are gone and the water with them.
 */
export const mission37: MissionDef = {
  id: 37,
  title: 'Paddling Pool',
  focus: 'Air and water',
  briefing: {
    situation:
      'It was thirty degrees, so somebody filled the paddling pool. Colonel Umber got there before the children. He has a Command Post on the rubber island in the middle, a mortar next to it, and two pumps on the shore that keep the water up. None of us can swim. We are hollow, but not that kind of hollow.',
    orders: [
      'Fit a Gearworks and get two Windup Helicopters into the air.',
      'Destroy both pumps on the shore.',
      'When the pool has run dry, cross it and destroy the Tan Command Post.',
    ],
    advice: [
      'Helicopters see across the water and nothing on the island can hide from them. Keep them away from Corkers.',
      'One pump is in the north, one in the east. The shore is long; bring everybody.',
      'Do not stand in the pool while there is still water in it.',
    ],
  },
  debrief:
    'The pool is empty, the island is ours, and it squeaks when you walk on it. Colonel Umber got away on a sponge. The ants have asked, in their way, whether anybody still needs the ice cream stick.',
  map: {
    width: 118,
    height: 84,
    seed: 137,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      { surface: 'tile', shape: 'circle', x: POOL.x, y: POOL.y, r: 27, rough: 0 },
      { surface: 'sand', shape: 'circle', x: POOL.x, y: POOL.y, r: 10, rough: 0.6 },
      { surface: 'dirt', shape: 'circle', x: 14, y: 66, r: 12, rough: 2 },
      { surface: 'patio', shape: 'rect', x: 48, y: 0, w: 24, h: 11, rough: 0 },
      { surface: 'patio', shape: 'rect', x: 97, y: 34, w: 21, h: 17, rough: 0 },
      { surface: 'dirt', shape: 'path', points: [at(22, 58), at(24, 36), at(36, 14), at(50, 7)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(24, 70), at(56, 76), at(88, 68), at(102, 52)], width: 4 },
      { surface: 'mud', shape: 'circle', x: 30, y: 60, r: 4, rough: 1.4 },
      { surface: 'tallgrass', shape: 'circle', x: 10, y: 18, r: 8, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 106, y: 14, r: 7, rough: 2 },
    ],
    hills: [
      { x: POOL.x, y: POOL.y, r: 29, height: -1.5, plateau: 0.8 },
      { x: POOL.x, y: POOL.y, r: 14, height: 1.7, plateau: 0.68 },
    ],
    hoses: [{ points: [at(72, 0), at(76, 5), at(84, 6), at(92, 3), at(100, 0)], color: 'blue' }],
    props: [
      prop('ball', 40, 33, { variant: 3 }),
      prop('bucket', 75, 56, { variant: 0 }),
      prop('trowel', 45, 52, { rot: 0.7 }),
      prop('bowl', 80, 30, { variant: 1 }),
      ...props('stick', [[50, 22, 0.4], [70, 21, 2.2]]),
      ...wall('planterBox', 84, 12, 96, 16, 3, 7),
      prop('wateringCan', 34, 4, { rot: 0.2 }),
      prop('flowerpot', 6, 40, { variant: 3 }), prop('flowerpotTipped', 104, 58, { rot: 0.9 }),
      prop('stump', 28, 24), prop('gnome', 92, 60, { variant: 1 }),
      prop('boot', 44, 80, { rot: 0.2 }), prop('slipper', 26, 47, { rot: 1.4, variant: 0 }), prop('slipper', 30.5, 47.5, { rot: 1.6, variant: 0 }),
      ...props('rock', [[36, 66], [22, 14], [78, 72], [96, 26], [110, 28], [56, 81], [18, 50]]),
      ...props('pebble', [[32, 70], [30, 32], [74, 79], [92, 56], [44, 12], [80, 9]]),
      ...props('mushroom', [[4, 22], [14, 10], [112, 74], [108, 78]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 371, 2, 2, 28, 80, 60),
      ...strew(['clover', 'daisy', 'grassTuft'], 372, 88, 2, 28, 80, 44),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'gunner', 'lobber', 'rocketeer', 'thumper', 'scrapHauler', 'dozer', 'tank', 'buggy', 'halftrack', 'helicopter', 'stickerLayer', 'popbot', 'mortar'],
    upgrades: ['locker', 'annex', 'gearworks', 'mast'],
    support: ['airmail', 'flare'],
    unitCap: 60,
    lighting: 'noon',
  },
  start: {
    plastic: 700,
    power: 120,
    camera: at(18, 64),
    units: [
      { unit: 'worker', x: 14, y: 72, count: 7 },
      { unit: 'trooper', x: 22, y: 60, count: 7 },
      { unit: 'gunner', x: 24, y: 63, count: 2 },
      { unit: 'medic', x: 20, y: 62 },
      // The north pump.
      tan('trooper', 56, 12, 5, 7, { facing: 2.6 }), tan('gunner', 51, 10, 2, 5), tan('medic', 60, 9, 1, 4),
      // The east pump.
      tan('trooper', 97, 48, 5, 7, { facing: 2.6 }), tan('gunner', 97, 53, 1, 5), tan('rocketeer', 101, 45, 2, 5), tan('thumper', 107, 42, 1, 4),
      // The island.
      { unit: 'worker', x: 61, y: 45, count: 3, faction: 'tan' },
      tan('trooper', 55, 38, 4, 5), tan('mortar', 65, 43.5, 1, 3), tan('rocketeer', 65, 39, 1, 4),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 9, ty: 63, upgrades: ['annex'] },
      { building: 'barracks', tx: 16, ty: 67, upgrades: ['locker'] },
      { building: 'power', tx: 8, ty: 70 },
      { building: 'workshop', tx: 13, ty: 56 },
      { building: 'power', tx: 58, ty: 5, faction: 'tan', tag: 'pump' }, { building: 'gunnest', tx: 50, ty: 6, faction: 'tan' }, { building: 'tower', tx: 63, ty: 8, faction: 'tan' },
      { building: 'power', tx: 105, ty: 45, faction: 'tan', tag: 'pump' }, { building: 'gunnest', tx: 98, ty: 50, faction: 'tan' }, { building: 'bunker', tx: 100, ty: 39, faction: 'tan' },
      { building: 'hq', tx: 58, ty: 39, faction: 'tan', tag: 'island' },
      { building: 'barracks', tx: 62, ty: 34, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyRobot', x: 6, y: 58, amount: 2200 },
      { node: 'toyTruck', x: 21, y: 75, amount: 2200 },
      { node: 'batteryPack', x: 5, y: 76, amount: 1400 },
      { node: 'toyCastle', x: 34, y: 80, amount: 2600 },
      { node: 'toyTruck', x: 8, y: 30, amount: 1700 },
      { node: 'toyRobot', x: 55, y: 47, amount: 1200 },
      ...HILL.nodes,
    ],
  },
  zones: [],
  tan: {
    plastic: 200,
    power: 60,
    rules: { units: ['worker', 'trooper'], unitCap: 30 },
    commander: { style: 'garrison', firstAttack: 3000, interval: 600, size: 4, growth: 0, maxSize: 4, mix: ['trooper'] },
  },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'gear', kind: 'upgrade', upgrade: 'gearworks', count: 1, text: 'Fit a Gearworks', hint: 'Select the Workshop. The refit adds the Windup Helicopter and three more vehicles.' },
    { id: 'air', kind: 'train', unit: 'helicopter', count: 2, text: 'Assemble two Windup Helicopters', after: ['gear'], hint: 'They cost power. A second Battery Station pays for itself.' },
    { id: 'pumps', kind: 'destroy', tag: 'pump', count: 2, text: 'Destroy both pumps', hint: 'One on the north shore, one on the east shore. No pumps, no pool.', markers: [at(59, 6), at(106, 46)] },
    { id: 'conquer', kind: 'conquer', text: 'Destroy the Command Post on the island', after: ['pumps'], hint: 'Wait until the last puddle is gone, then from all sides at once.', markers: [at(60, 41)] },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'The Command Post is under water, and it was not even in the pool.' }],
  triggers: [
    { id: 'fill', when: { kind: 'time', at: 0 }, do: [{ kind: 'water', level: -0.45, seconds: 0.1 }] },
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'An island. He has built himself an island. Sprue, how deep is that? Never mind. Too deep.' }] },
    { id: 'look', when: { kind: 'time', at: 18 }, do: [{ kind: 'reveal', x: 60, y: 41, radius: 11, seconds: 10 }, { kind: 'ping', x: 60, y: 41 }, { kind: 'message', speaker: 'engineer', text: 'Two pumps keep it full, one north, one east. Pull their plugs and the pool is a car park. Until then we need something that flies.' }] },
    { id: 'umber', when: { kind: 'time', at: 70 }, do: [{ kind: 'message', speaker: 'rival', text: 'Come and get me, Resin. Bring a towel.', tone: 'warning' }] },
    ...raids('shore', [220, 330, 440, 560, 690, 820], (i) => [
      { units: [['trooper', 4 + i], ['gunner', Math.min(3, i)], ['tank', i > 1 ? Math.min(3, i - 1) : 0]], path: i % 2 ? NORTH : SOUTH, text: ['Tan squad on the south shore, coming around the pool!', 'And now along the hedge in the north.', 'They have brought a tank. It is keeping well away from the water.'][i] },
    ]),
    { id: 'one', when: { kind: 'destroyed', tag: 'pump' }, do: [{ kind: 'reveal', x: 60, y: 41, radius: 30, seconds: 12 }, { kind: 'water', level: -3, seconds: 24 }, { kind: 'message', speaker: 'engineer', text: 'Both pumps are off. Listen to that. Glug. Everybody out of the pool until it stops!', tone: 'success' }, { kind: 'ping', x: 60, y: 41 }] },
    { id: 'dry', when: { kind: 'objective', id: 'pumps', delay: 26 }, do: [{ kind: 'message', speaker: 'rival', text: 'That is... that is my water. You cannot simply... Everybody to the edge! Everybody!', tone: 'warning' }] },
  ],
  tips: [
    { id: 'fly', text: 'Helicopters fly over water and walls. Badly damaged ones go home by themselves.', when: { kind: 'objective', id: 'air' }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 720,
};
