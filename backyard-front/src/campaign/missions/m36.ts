import type { MissionDef } from '../../shared/mission';
import { anthill, at, beat, mines, prop, props, strew, tan, wall } from './kit';

const HILL = anthill(4, 5, [[24, 20], [18, 28]], 6);

/**
 * The driveway: hard ground, long views and springs under tension. Two Tan
 * Workshops turn out tanks until somebody turns them off.
 */
export const mission36: MissionDef = {
  id: 36,
  title: 'Driveway',
  focus: 'Tanks',
  briefing: {
    situation:
      'The driveway is flat, wide and hard, and at night you can hear them winding things up. Colonel Umber has two Workshops at the garage door and builds Windup Tanks as fast as the springs will take it. If they reach the lawn, there will be no lawn.',
    orders: [
      'Build a Workshop and wind up three tanks of our own.',
      'Destroy both Tan Workshops in front of the garage.',
    ],
    advice: [
      'Corkers go through armour like a finger through foil. Keep them behind the tanks.',
      'A Snap-Lid Bunker in the narrow part between the bricks holds up a column for as long as somebody repairs it.',
      'There are two tanks of ours by the oil stain, out of spring. They only need somebody with a key.',
    ],
  },
  debrief:
    'Both Workshops are flat, and flatter in some places than in others. The garage door is down one hand\'s width from the ground. Something behind it is still ticking. We have agreed not to look under it today.',
  map: {
    width: 112,
    height: 78,
    seed: 136,
    base: 'stone',
    backdrop: 'house',
    patches: [
      { surface: 'lawn', shape: 'rect', x: 0, y: 50, w: 44, h: 28, rough: 1.2 },
      { surface: 'lawn', shape: 'rect', x: 0, y: 0, w: 22, h: 34, rough: 1.2 },
      { surface: 'lawn', shape: 'rect', x: 92, y: 54, w: 20, h: 24, rough: 1.2 },
      { surface: 'patio', shape: 'rect', x: 72, y: 0, w: 40, h: 26, rough: 0 },
      { surface: 'dirt', shape: 'circle', x: 14, y: 64, r: 11, rough: 2 },
      { surface: 'mud', shape: 'circle', x: 60, y: 62, r: 6, rough: 1.6 },
      { surface: 'mulch', shape: 'path', points: [at(44, 78), at(46, 64), at(44, 52)], width: 3, rough: 0.6 },
      { surface: 'moss', shape: 'circle', x: 62, y: 20, r: 4, rough: 1.4 },
    ],
    hills: [{ x: 14, y: 64, r: 13, height: 0.4, plateau: 0.6 }, { x: 102, y: 66, r: 9, height: 1 }],
    hoses: [{ points: [at(48, 0), at(50, 8), at(46, 14), at(49, 20)], color: 'yellow' }],
    props: [
      // A row of bricks along the edge, and a gap in it.
      ...wall('brick', 34, 44, 46, 38, 1.8, 3.6), ...wall('brick', 54, 34, 66, 38, 1.8, 3.6),
      prop('bucket', 70, 32, { variant: 0 }), prop('paintCan', 88, 30, { variant: 2 }), prop('paintCan', 91, 32, { variant: 0 }),
      prop('crate', 108, 34, { w: 6, h: 9 }),
      prop('boot', 28, 24, { rot: 0.8 }),
      prop('trowel', 84, 60, { rot: 0.6 }),
      prop('rake', 74, 70, { rot: 0.1 }),
      prop('wateringCan', 96, 48, { rot: 0.4 }),
      prop('flowerpot', 28, 72, { variant: 1 }), prop('flowerpotTipped', 40, 58, { rot: 1.2 }),
      prop('ball', 38, 8, { variant: 1 }),
      prop('stump', 6, 44),
      ...props('rock', [[26, 48], [52, 50], [78, 44], [66, 54], [90, 68], [34, 32], [58, 12]]),
      ...props('pebble', [[48, 44], [64, 46], [76, 34], [84, 38], [42, 26], [56, 28], [30, 40]]),
      ...props('domino', [[72, 56, 0.4], [58, 42, 1.1]]),
      ...strew(['clover', 'grassTuft', 'daisy', 'leaf'], 361, 2, 50, 38, 26, 50),
      ...strew(['leaf', 'twig', 'bottleCap'], 362, 24, 4, 84, 70, 44),
      ...strew(['clover', 'daisy', 'grassTuft'], 363, 2, 2, 18, 30, 26),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'gunner', 'lobber', 'rocketeer', 'sweeper', 'scrapHauler', 'dozer', 'tank', 'buggy'],
    upgrades: ['locker', 'annex'],
    unitCap: 56,
    lighting: 'noon',
  },
  start: {
    plastic: 600,
    power: 80,
    camera: at(18, 62),
    units: [
      { unit: 'worker', x: 14, y: 70, count: 7 },
      { unit: 'trooper', x: 23, y: 58, count: 6 },
      { unit: 'rocketeer', x: 21, y: 60, count: 2 },
      { unit: 'medic', x: 19, y: 59 },
      { unit: 'sweeper', x: 25, y: 61 },
      { unit: 'tank', x: 58, y: 68, count: 2, stranded: true, tag: 'unwound' },
      { unit: 'worker', x: 98, y: 5, count: 5, faction: 'tan' },
      { unit: 'trooper', x: 88, y: 24, count: 4, faction: 'tan', facing: 2.4 },
      { unit: 'rocketeer', x: 92, y: 24, count: 2, faction: 'tan', facing: 2.4 },
      tan('trooper', 62, 60, 3, 6), tan('gunner', 66, 64, 1, 5),
      tan('trooper', 50, 32, 3, 6, { facing: 2.2 }),
      beat('tank', 1, [70, 48], [86, 50], [84, 36], [68, 42]),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 10, ty: 61, upgrades: ['annex'] },
      { building: 'barracks', tx: 17, ty: 65, upgrades: ['locker'] },
      { building: 'power', tx: 8, ty: 68 },
      { building: 'hq', tx: 97, ty: 9, faction: 'tan', tag: 'garage-post' },
      { building: 'barracks', tx: 104, ty: 14, faction: 'tan', upgrades: ['locker'] },
      { building: 'workshop', tx: 82, ty: 8, faction: 'tan', tag: 'garage' },
      { building: 'workshop', tx: 96, ty: 20, faction: 'tan', tag: 'garage' },
      { building: 'power', tx: 90, ty: 4, faction: 'tan' }, { building: 'power', tx: 106, ty: 6, faction: 'tan' },
      { building: 'gunnest', tx: 79, ty: 15, faction: 'tan' }, { building: 'bunker', tx: 87, ty: 18, faction: 'tan' }, { building: 'tower', tx: 92, ty: 27, faction: 'tan' },
      { building: 'gunnest', tx: 101, ty: 27, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyTruck', x: 21, y: 72, amount: 2200 },
      { node: 'toyRobot', x: 6, y: 58, amount: 1900 },
      { node: 'batteryPack', x: 7, y: 74, amount: 1100 },
      { node: 'toyCastle', x: 36, y: 67, amount: 2400 },
      { node: 'toyTruck', x: 30, y: 54, amount: 1300 },
      { node: 'toyTruck', x: 104, y: 3.5, amount: 2600 },
      { node: 'toyCastle', x: 76, y: 5, amount: 2600 },
      ...HILL.nodes,
    ],
    mines: mines([76, 22], [78.5, 24], [81, 26], [74, 18]),
  },
  zones: [],
  tan: {
    plastic: 350,
    power: 200,
    rules: { units: ['worker', 'trooper', 'medic', 'rocketeer', 'tank'], upgrades: ['locker'], unitCap: 34 },
    commander: { style: 'garrison', firstAttack: 270, interval: 125, size: 5, growth: 1.5, maxSize: 14, mix: ['tank', 'tank', 'trooper', 'rocketeer'] },
  },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'workshop', kind: 'build', building: 'workshop', count: 1, text: 'Build a Workshop', hint: 'It needs a Barracks and a Battery Station. Leave room in front of the door.' },
    { id: 'tanks', kind: 'train', unit: 'tank', count: 3, text: 'Wind up three tanks', after: ['workshop'], hint: 'A second Battery Station keeps the springs supplied.' },
    { id: 'garage', kind: 'destroy', tag: 'garage', count: 2, text: 'Destroy both Tan Workshops', hint: 'In front of the garage door, north-east. Mines lie on the straight way in.', markers: [at(84, 10), at(98, 22)] },
    { id: 'unwound', kind: 'rescue', tag: 'unwound', count: 2, optional: true, text: 'Wind up the two tanks by the oil stain', hint: 'South, past the bricks. Four tan soldiers are trying to find the key.' },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'The Command Post has tyre marks on it. All over it.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Hear that? Crick, crick, crick. That is a tank being wound up. That is another. Get me a Workshop, please, and somebody with strong fingers.' }] },
    { id: 'umber', when: { kind: 'time', at: 50 }, do: [{ kind: 'message', speaker: 'rival', text: 'You took the lid, Resin. I took the instructions. Guess who can build a tank without parts left over.', tone: 'warning' }] },
    { id: 'column', when: { kind: 'time', at: 245 }, do: [{ kind: 'message', speaker: 'scout', text: 'Column on the driveway! Springs, helmets, more springs. Corkers forward!', tone: 'warning' }, { kind: 'ping', x: 70, y: 40, tone: 'warning' }] },
    { id: 'unwound', when: { kind: 'rescued', tag: 'unwound' }, do: [{ kind: 'message', speaker: 'engineer', text: 'Both of them run. One pulls to the left. I am told that is character.', tone: 'success' }] },
    { id: 'ants', when: { kind: 'time', at: 150 }, do: [{ kind: 'message', speaker: 'scout', text: 'The ants have stopped at the edge of the lawn to watch. One of them brought a crumb. I think this is entertainment.' }] },
    { id: 'tanks', when: { kind: 'objective', id: 'tanks', delay: 1 }, do: [{ kind: 'message', speaker: 'command', text: 'Three tanks. That is a column if you squint. To the garage, soldiers, and bring somebody who can see mines.', tone: 'success' }] },
  ],
  tips: [
    { id: 'power', text: 'Tanks cost power. Haulers can fetch it from the battery pack, or build a second Battery Station.', when: { kind: 'objective', id: 'workshop' }, until: { kind: 'seconds', seconds: 16 } },
  ],
  parTime: 780,
};
