import type { MissionDef } from '../../shared/mission';
import { anthill, at, beat, mines, prop, props, strew, tan, wall } from './kit';

const HILL = anthill(60, 86, [[50, 74], [76, 80]], 8);

/**
 * The tree stump at the end of the garden, at first light. Two outer posts and
 * the fort on the roots, with everything both armies have.
 */
export const mission42: MissionDef = {
  id: 42,
  title: 'The Other Half',
  focus: 'Final battle',
  briefing: {
    situation:
      'The trucks are ours, the pool is dry, and Colonel Umber has nowhere left to move to. He has dug in around the old tree stump at the end of the garden with his three heroes and everything that still winds up. In the toy box the left half is still empty. Colonel Resin has dusted it.',
    orders: [
      'Destroy the post at the woodpile and the post at the rhubarb.',
      'Break the fort on the tree stump.',
    ],
    advice: [
      'The outer posts feed the fort. As long as one of them stands, it never runs out of anything.',
      'Some of his soldiers are tired of this. Give them a chance to say so.',
      'Umber\'s heroes recover when nobody shoots at them. Aim everything at one of them until it is over.',
      'The sun is behind us. For once that is on purpose.',
    ],
  },
  debrief:
    'Colonel Umber came out by himself, with his helmet under his arm, and looked at the lid. "It was always a bit dark in there," he said. Colonel Resin has had a hole drilled in it, on the left side, with a view of the garden. Green and tan went home in one row. In front of them walked an ant with a crumb. Nobody knows where it was going, but it seemed to be the right way.',
  map: {
    width: 128,
    height: 94,
    seed: 142,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 17, y: 74, r: 14, rough: 2 },
      { surface: 'mulch', shape: 'circle', x: 106, y: 20, r: 19, rough: 2 },
      { surface: 'moss', shape: 'circle', x: 108, y: 18, r: 9, rough: 1.6 },
      { surface: 'wood', shape: 'rect', x: 8, y: 6, w: 26, h: 16, rough: 0.6 },
      { surface: 'mulch', shape: 'circle', x: 104, y: 76, r: 13, rough: 1.8 },
      { surface: 'dirt', shape: 'path', points: [at(22, 62), at(26, 44), at(24, 26)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(28, 74), at(52, 68), at(78, 72), at(94, 75)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(28, 66), at(46, 52), at(66, 44), at(82, 34), at(94, 26)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(36, 16), at(58, 14), at(80, 18), at(90, 20)], width: 3.4 },
      { surface: 'dirt', shape: 'path', points: [at(104, 64), at(108, 50), at(106, 38)], width: 3.4 },
      { surface: 'mud', shape: 'circle', x: 60, y: 30, r: 5, rough: 1.6 },
      { surface: 'mud', shape: 'circle', x: 82, y: 54, r: 5, rough: 1.6 },
      { surface: 'tallgrass', shape: 'circle', x: 46, y: 34, r: 7, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 66, y: 60, r: 6, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 122, y: 52, r: 6, rough: 2 },
    ],
    hills: [{ x: 17, y: 74, r: 16, height: 0.5, plateau: 0.6 }, { x: 107, y: 19, r: 22, height: 1.6, plateau: 0.66 }, { x: 104, y: 76, r: 15, height: 0.6, plateau: 0.6 }, { x: 56, y: 46, r: 8, height: 1 }],
    hoses: [{ points: [at(0, 52), at(8, 50), at(14, 54), at(18, 50)], color: 'yellow' }],
    props: [
      // The stump, and its roots as walls around the fort.
      prop('stump', 116, 8, { scale: 1.8 }),
      ...wall('root', 88, 8, 90, 15, 1.4, 7), ...wall('root', 91, 30, 97, 37, 1.4, 7), ...wall('root', 111, 38, 122, 33, 1.4, 7),
      ...wall('log', 6, 24, 18, 25, 2, 7), ...wall('log', 34, 4, 35, 11, 2, 7),
      ...wall('planterBox', 88, 64, 96, 62, 3, 9), ...wall('planterBox', 116, 66, 118, 74, 3, 9),
      prop('wateringCan', 74, 24, { rot: 0.6 }), prop('flowerpot', 44, 24, { variant: 3 }), prop('flowerpotTipped', 72, 54, { rot: 0.8 }),
      prop('gnome', 40, 60, { variant: 0 }), prop('gnome', 84, 84, { variant: 2 }),
      prop('ball', 52, 6, { variant: 2 }), prop('boot', 34, 86, { rot: 0.4 }), prop('bucket', 66, 78, { variant: 1 }),
      prop('stump', 36, 48), prop('stump', 90, 46),
      ...props('rock', [[52, 60], [58, 38], [74, 40], [86, 28], [100, 52], [30, 34], [14, 38], [64, 16], [48, 82], [116, 60], [78, 64]]),
      ...props('brick', [[62, 50, 0.5], [40, 40, 1.2], [84, 78, 0.3], [70, 8, 0.1]]),
      ...props('mushroom', [[98, 6], [104, 5], [122, 18], [120, 24], [96, 84], [110, 86], [12, 4]], 1.2),
      ...props('pebble', [[34, 68], [44, 56], [70, 70], [80, 38], [22, 34], [50, 18], [104, 56]]),
      ...props('pinecone', [[76, 12], [56, 26], [112, 44]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 421, 2, 26, 84, 66, 150),
      ...strew(['leaf', 'twig', 'petal'], 422, 86, 2, 40, 90, 70),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'scrapHauler', 'dozer', 'tank', 'buggy', 'halftrack', 'mortar', 'helicopter', 'stickerLayer', 'popbot', 'sprue', 'dash', 'mold'],
    upgrades: ['annex', 'mast', 'locker', 'gearworks', 'arcCoil', 'skyZapper'],
    support: ['airmail', 'flare'],
    unitCap: 80,
    lighting: 'dawn',
  },
  start: {
    plastic: 900,
    power: 140,
    camera: at(22, 72),
    units: [
      { unit: 'worker', x: 16, y: 82, count: 8 },
      { unit: 'scrapHauler', x: 25, y: 83 },
      { unit: 'sprue', x: 28, y: 68 }, { unit: 'dash', x: 30, y: 70 }, { unit: 'mold', x: 28, y: 72 },
      { unit: 'trooper', x: 31, y: 66, count: 6 },
      { unit: 'gunner', x: 32, y: 70, count: 2 },
      { unit: 'rocketeer', x: 31, y: 73, count: 2 },
      { unit: 'medic', x: 27, y: 75, count: 2 },
      { unit: 'sweeper', x: 25, y: 66, count: 2 },
      // The fort on the roots.
      { unit: 'worker', x: 112, y: 14, count: 6, faction: 'tan' },
      { unit: 'trooper', x: 98, y: 24, count: 5, faction: 'tan' },
      { unit: 'sprue', x: 96, y: 27, faction: 'tan', guard: { radius: 7 }, facing: 2.4 }, { unit: 'dash', x: 104, y: 22, faction: 'tan', guard: { radius: 5 }, facing: 2.4 }, { unit: 'mold', x: 100, y: 17, faction: 'tan', guard: { radius: 6 }, facing: 2.4 },
      tan('trooper', 93, 24, 7, 5, { facing: 2.4 }), tan('trooper', 105, 34, 6, 5, { facing: 1.8 }), tan('gunner', 95, 21, 3, 5), tan('gunner', 107, 32, 2, 5), tan('rocketeer', 98, 28, 3, 5), tan('rocketeer', 109, 30, 2, 5), tan('thumper', 108, 25, 2, 3), tan('medic', 101, 25, 2, 4),
      tan('tank', 100, 31, 3, 6, { facing: 2 }),
      // The woodpile: mines, and people who sit behind them.
      tan('trooper', 24, 20, 7, 6, { facing: 1.6 }), tan('gunner', 28, 18, 3, 5, { facing: 1.6 }), tan('marksman', 16, 17, 3, 4, { facing: 1.6 }), tan('thumper', 22, 15, 1, 3), tan('medic', 20, 16, 2, 4),
      // The rhubarb: wheels.
      tan('trooper', 96, 72, 7, 6), tan('rocketeer', 97, 77, 3, 5), tan('tank', 98, 69, 2, 6), tan('tank', 98, 81, 1, 6), tan('halftrack', 101, 80, 1, 6), tan('medic', 101, 74, 2, 4),
      beat('tank', 1, [80, 70], [88, 56], [100, 60], [92, 74]),
      // Four who have had enough.
      tan('trooper', 64, 42, 4, 7, { tag: 'tired' }), tan('gunner', 67, 45, 2, 6, { tag: 'tired' }), tan('medic', 68, 42, 1, 5, { tag: 'tired' }),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 13, ty: 72, upgrades: ['annex'] },
      { building: 'barracks', tx: 20, ty: 76, upgrades: ['locker'] },
      { building: 'power', tx: 8, ty: 70 },
      { building: 'hq', tx: 106, ty: 16, faction: 'tan', tag: 'fort', upgrades: ['annex'] },
      { building: 'barracks', tx: 99, ty: 11, faction: 'tan', upgrades: ['locker'] },
      { building: 'workshop', tx: 112, ty: 24, faction: 'tan' },
      { building: 'power', tx: 114, ty: 17, faction: 'tan' }, { building: 'power', tx: 106, ty: 7, faction: 'tan' },
      { building: 'gunnest', tx: 91, ty: 18, faction: 'tan' }, { building: 'gunnest', tx: 93, ty: 26, faction: 'tan' }, { building: 'gunnest', tx: 103, ty: 37, faction: 'tan' },
      { building: 'bunker', tx: 90, ty: 22, faction: 'tan' }, { building: 'tower', tx: 98, ty: 34, faction: 'tan' },
      { building: 'hq', tx: 19, ty: 10, faction: 'tan', tag: 'woodpile' },
      { building: 'gunnest', tx: 25, ty: 21, faction: 'tan' }, { building: 'gunnest', tx: 19, ty: 21, faction: 'tan' }, { building: 'bunker', tx: 30, ty: 15, faction: 'tan' },
      { building: 'hq', tx: 104, ty: 74, faction: 'tan', tag: 'rhubarb' },
      { building: 'gunnest', tx: 95, ty: 66, faction: 'tan' }, { building: 'gunnest', tx: 94, ty: 79, faction: 'tan' }, { building: 'bunker', tx: 93, ty: 74, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyRobot', x: 7, y: 77, amount: 2800 },
      { node: 'toyTruck', x: 22, y: 86, amount: 2800 },
      { node: 'batteryPack', x: 9, y: 85, amount: 1800 },
      { node: 'toyCastle', x: 40, y: 72, amount: 3400 },
      { node: 'toyTruck', x: 10, y: 58, amount: 1700 },
      { node: 'toyCastle', x: 56, y: 22, amount: 2400 },
      { node: 'toyTruck', x: 94, y: 5, amount: 1500 },
      { node: 'toyRobot', x: 121, y: 14, amount: 1400 },
      { node: 'batteryPack', x: 112, y: 4, amount: 1200 },
      { node: 'toyRobot', x: 112, y: 82, amount: 1700 },
      ...HILL.nodes,
    ],
    mines: mines([22, 27], [24, 28.5], [26.5, 27], [28, 29], [23, 31], [26, 32], [29, 25], [20, 28]),
  },
  zones: [],
  tan: { plastic: 600, power: 200, rules: { unitCap: 96 }, commander: { style: 'full', firstAttack: 230, interval: 135, size: 10, growth: 2, maxSize: 24 } },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'woodpile', kind: 'destroy', tag: 'woodpile', count: 1, text: 'Destroy the post at the woodpile', hint: 'Straight north. The path in front of it is mined.', markers: [at(21, 12)] },
    { id: 'rhubarb', kind: 'destroy', tag: 'rhubarb', count: 1, text: 'Destroy the post at the rhubarb', hint: 'Far east, along the lower path. Bring Corkers for the tanks.', markers: [at(106, 76)] },
    { id: 'conquer', kind: 'conquer', text: 'Break the fort on the tree stump', hint: 'North-east, between the roots. The way in from the south has fewer guns.', after: ['woodpile', 'rhubarb'], markers: [at(108, 18)] },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'Our last Command Post has fallen. The right half of the box is empty now, too.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'Good morning, soldiers. That is the end of the garden, and behind it there is only fence. We have come to bring them home. They do not know it yet.' }] },
    { id: 'umber', when: { kind: 'time', at: 40 }, do: [{ kind: 'message', speaker: 'rival', text: 'Do you know why I left, Resin? Six winters, and nobody ever asked who gets the side with the light.', tone: 'warning' }] },
    {
      id: 'tired', when: { kind: 'any', of: [{ kind: 'destroyed', tag: 'woodpile' }, { kind: 'destroyed', tag: 'rhubarb' }] },
      do: [
        { kind: 'convertTag', tag: 'tired', faction: 'player' },
        { kind: 'grant', plastic: 300 },
        { kind: 'ping', x: 65, y: 43 },
        { kind: 'message', speaker: 'scout', text: 'Do not shoot at the ones in the middle! They have painted one sleeve green. They say they would like to go home, and they know the way through the roots.', tone: 'success' },
      ],
    },
    {
      id: 'rows', when: { kind: 'all', of: [{ kind: 'destroyed', tag: 'woodpile' }, { kind: 'destroyed', tag: 'rhubarb' }] },
      do: [
        { kind: 'grant', plastic: 300 },
        { kind: 'message', speaker: 'rival', text: 'Two posts gone, and seven of mine are wearing green. You did not even shout at them. How do you do that?', tone: 'warning' },
      ],
    },
    {
      id: 'ants', when: { kind: 'time', at: 260 },
      do: [{ kind: 'message', speaker: 'scout', text: 'The ants have not looked up once. A war on both sides of them, and all they see is a crumb. I am beginning to understand them.' }, { kind: 'ping', x: 62, y: 80 }],
    },
  ],
  parTime: 960,
};
