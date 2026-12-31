import type { MissionDef } from '../../shared/mission';
import { anthill, at, prop, props, strew, tan, wall } from './kit';

const HILL = anthill(42, 3, [[45, 26], [40, 32]], 6);

/**
 * Under the clothesline. Two towels have come down, and the first proper Tan
 * camp stands behind the second one.
 */
export const mission32: MissionDef = {
  id: 32,
  title: 'The Clothesline',
  focus: 'Attack',
  briefing: {
    situation:
      'It is washing day. Between the two poles of the clothesline lie a red towel, a blue towel and a sock nobody misses, and at the far end Colonel Umber has set up his first real camp: a Command Post, a Barracks and a gun behind the peg basket.',
    orders: [
      'Fit out a base and train six Troopers.',
      'Put a Cap Gun Nest where the Tan squads come through.',
      'Destroy the Tan Command Post at the far pole.',
    ],
    advice: [
      'Patchers mend soldiers while they march. Two of them are worth four more Troopers.',
      'A Skater sees far and runs fast. Look first, then attack.',
      'Tan squads come every few minutes. The best time to attack is right after one of them has failed.',
    ],
  },
  debrief:
    'The camp behind the peg basket is a heap of tan plastic, and the towels are ours to dry off with. Colonel Umber left through the tulips, walking backwards, so that it would look like an advance.',
  map: {
    width: 92,
    height: 64,
    seed: 132,
    base: 'lawn',
    backdrop: 'hedge',
    patches: [
      { surface: 'rug', shape: 'rect', x: 26, y: 34, w: 18, h: 12, rough: 0 },
      { surface: 'carpet', shape: 'rect', x: 50, y: 14, w: 17, h: 12, rough: 0 },
      { surface: 'dirt', shape: 'circle', x: 13, y: 48, r: 11, rough: 2 },
      { surface: 'dirt', shape: 'circle', x: 78, y: 13, r: 10, rough: 2 },
      { surface: 'dirt', shape: 'path', points: [at(20, 50), at(36, 53), at(52, 48), at(64, 36), at(74, 20)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(18, 42), at(24, 28), at(36, 18), at(50, 11), at(68, 11)], width: 3.4 },
      { surface: 'mulch', shape: 'circle', x: 82, y: 46, r: 9, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 72, y: 56, r: 6, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 10, y: 18, r: 7, rough: 2 },
    ],
    hills: [{ x: 13, y: 48, r: 14, height: 0.5, plateau: 0.6 }, { x: 78, y: 13, r: 13, height: 0.7, plateau: 0.6 }, { x: 57, y: 34, r: 7, height: 0.9 }],
    hoses: [{ points: [at(24, 0), at(25, 7), at(20, 12), at(23, 18)], color: 'yellow' }],
    props: [
      // The two poles, and what fell off the line between them.
      prop('chairLeg', 3, 58), prop('chairLeg', 86, 4, { scale: 1.3 }),
      ...props('stick', [[31, 31, 0.4], [47, 40, 1.2], [58, 29, 0.2], [69, 24, 1.8], [40, 49, 2.6]]),
      prop('slipper', 48, 55, { rot: 0.5, variant: 1 }),
      prop('bucket', 65, 7, { variant: 0 }),
      ...wall('crate', 66, 27, 71, 30, 3, 6),
      prop('flowerpotTipped', 34, 9, { rot: 0.3 }),
      prop('flowerpot', 58, 57, { variant: 3 }),
      prop('stump', 28, 24),
      prop('gnome', 86, 34, { variant: 0 }),
      prop('ball', 8, 30, { variant: 0 }),
      ...props('rock', [[20, 36], [48, 31], [60, 43], [76, 28], [54, 7], [84, 24]]),
      ...props('mushroom', [[80, 50], [84, 43], [77, 45]]),
      ...props('pebble', [[26, 48], [44, 14], [66, 40], [52, 52], [72, 34]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'petal'], 321, 2, 2, 88, 60, 120),
    ],
  },
  rules: { buildings: ['hq', 'depot', 'barracks', 'gunnest', 'barricade'], units: ['worker', 'trooper', 'scout', 'medic'], unitCap: 40, lighting: 'noon' },
  start: {
    plastic: 260,
    power: 0,
    camera: at(16, 48),
    units: [
      { unit: 'worker', x: 14, y: 54, count: 4 },
      { unit: 'trooper', x: 22, y: 46, count: 4 },
      { unit: 'worker', x: 82, y: 7, count: 3, faction: 'tan' },
      tan('trooper', 72, 17, 3, 7, { facing: 2.4 }),
      tan('trooper', 63, 39, 2, 6, { facing: 2.6 }),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 9, ty: 46 },
      { building: 'hq', tx: 78, ty: 9, faction: 'tan', tag: 'pole-post' },
      { building: 'barracks', tx: 72, ty: 9, faction: 'tan' },
      { building: 'gunnest', tx: 71, ty: 18, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyTruck', x: 19, y: 55, amount: 1700 },
      { node: 'toyRobot', x: 7, y: 41, amount: 1500 },
      { node: 'toyCastle', x: 36, y: 57, amount: 1800 },
      { node: 'toyRobot', x: 84, y: 16, amount: 1600 },
      { node: 'toyCastle', x: 80, y: 39, amount: 1400 },
      ...HILL.nodes,
    ],
  },
  zones: [],
  tan: {
    plastic: 100,
    power: 0,
    rules: { units: ['worker', 'trooper'], unitCap: 13 },
    commander: { style: 'garrison', firstAttack: 230, interval: 130, size: 3, growth: 0.7, maxSize: 7, mix: ['trooper'] },
  },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'barracks', kind: 'build', building: 'barracks', count: 1, text: 'Build a Barracks', hint: 'Select a Hauler, press B, then B again.' },
    { id: 'train', kind: 'train', unit: 'trooper', count: 6, text: 'Train six Troopers', after: ['barracks'], hint: 'Queue them all at once and set a rally point with a right-click.' },
    { id: 'nest', kind: 'build', building: 'gunnest', count: 1, text: 'Build a Cap Gun Nest', after: ['barracks'], hint: 'On the dirt path east of the base. It holds the door while the squad is away.', markers: [at(24, 47)] },
    { id: 'conquer', kind: 'conquer', text: 'Destroy the Tan Command Post', hint: 'At the far pole. The gun covers the towel side; the path along the hedge is longer and quieter.', markers: [at(80, 11)] },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'The Command Post is gone. Somebody has hung a tan sock over what is left.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'Two towels, two armies. Barracks first. I want six rifles before that red one is dry.' }] },
    { id: 'umber', when: { kind: 'time', at: 60 }, do: [{ kind: 'message', speaker: 'rival', text: 'You build quickly, Resin. You always did. I will wait until it is finished, then I will take it.', tone: 'warning' }] },
    { id: 'ants', when: { kind: 'time', at: 100 }, do: [{ kind: 'message', speaker: 'scout', text: 'The ants have laid a road right across the blue towel. Crumbs one way, nothing the other way. Best organised army out here.' }] },
    { id: 'warn', when: { kind: 'time', at: 205 }, do: [{ kind: 'message', speaker: 'scout', text: 'They are lining up at the far pole. First squad is coming. Get behind the gun.', tone: 'warning' }] },
    { id: 'nest-up', when: { kind: 'objective', id: 'nest', delay: 1 }, do: [{ kind: 'grant', plastic: 60 }, { kind: 'message', speaker: 'engineer', text: 'Gun Nest is up. It only looks along one path at a time, so give it something to look at.', tone: 'success' }] },
  ],
  tips: [
    { id: 'rally', text: 'With the Barracks selected, right-click the ground. New soldiers will walk there on their own.', keys: ['Right Click'], when: { kind: 'objective', id: 'barracks' }, until: { kind: 'uiEvent', event: 'rallySet' } },
    { id: 'alert', text: 'Press Space to jump to the last alert, and Home to return to the Command Post.', keys: ['Space', 'Home'], when: { kind: 'time', at: 150 }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'attack', text: 'Press F and left-click near the Tan camp. The squad stops to fight whatever it meets.', keys: ['F', 'Left Click'], when: { kind: 'objective', id: 'train', delay: 3 }, until: { kind: 'uiEvent', event: 'attackOrdered' } },
  ],
  parTime: 600,
};
