import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, tan, wall } from './kit';

/**
 * The marble run beside the shed: three landings that pay plastic. The Tan
 * army wants the same three, and a small nest in the middle bites whoever
 * comes too close.
 */
export const mission33: MissionDef = {
  id: 33,
  title: 'Marble Run',
  focus: 'Holding ground',
  briefing: {
    situation:
      'Somebody built a marble run down the slope by the shed, and then it was lunchtime. Its three landings are full of loose plastic. Whoever stands on them gets paid. Colonel Umber can count to three as well, and he is already on his way.',
    orders: [
      'Fit a Specialist Locker and train two Rattlers.',
      'Take all three landings.',
      'Hold all three at the same time for 120 seconds in all.',
    ],
    advice: [
      'The clock runs only while all three flags are green, and it does not go back.',
      'Rattlers and a Cap Gun Nest hold a landing by themselves for a while. The squad runs to wherever it is loud.',
      'The nest by the middle landing bites both armies. Go around it, or close it.',
    ],
  },
  debrief:
    'Two minutes, all three flags, and a marble that came down by itself at the end and took a tan Trooper along. Nobody has claimed it. The ants from the middle have moved into the tunnel piece.',
  map: {
    width: 100,
    height: 76,
    seed: 133,
    base: 'lawn',
    backdrop: 'shed',
    patches: [
      { surface: 'wood', shape: 'rect', x: 24, y: 8, w: 18, h: 13, rough: 0 },
      { surface: 'wood', shape: 'rect', x: 43, y: 32, w: 17, h: 13, rough: 0 },
      { surface: 'wood', shape: 'rect', x: 62, y: 55, w: 18, h: 13, rough: 0 },
      { surface: 'dirt', shape: 'circle', x: 13, y: 60, r: 12, rough: 2 },
      { surface: 'dirt', shape: 'circle', x: 87, y: 14, r: 12, rough: 2 },
      { surface: 'sand', shape: 'path', points: [at(20, 54), at(26, 38), at(32, 22)], width: 4 },
      { surface: 'sand', shape: 'path', points: [at(24, 62), at(42, 63), at(62, 62)], width: 4 },
      { surface: 'sand', shape: 'path', points: [at(80, 20), at(76, 38), at(72, 55)], width: 4 },
      { surface: 'sand', shape: 'path', points: [at(76, 13), at(58, 13), at(42, 14)], width: 4 },
      { surface: 'mud', shape: 'circle', x: 36, y: 48, r: 4, rough: 1.2 },
      { surface: 'mud', shape: 'circle', x: 64, y: 28, r: 4, rough: 1.2 },
      { surface: 'tallgrass', shape: 'circle', x: 10, y: 30, r: 7, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 90, y: 47, r: 7, rough: 2 },
    ],
    hills: [{ x: 13, y: 60, r: 14, height: 0.5, plateau: 0.6 }, { x: 87, y: 14, r: 14, height: 0.5, plateau: 0.6 }, { x: 33, y: 14, r: 13, height: 1.6, plateau: 0.7 }, { x: 51, y: 38, r: 12, height: 1, plateau: 0.7 }],
    hoses: [],
    props: [
      // Rails between the landings.
      ...wall('blockWall', 43, 24, 48, 30, 1.4, 5),
      ...wall('blockWall', 58, 47, 63, 53, 1.4, 5),
      prop('blockTower', 25, 22), prop('blockTower', 41, 7), prop('blockTower', 60, 31), prop('blockTower', 44, 46), prop('blockTower', 81, 54), prop('blockTower', 61, 69),
      ...props('marble', [[36, 18], [47, 41], [69, 65], [52, 24], [29, 30], [84, 60], [20, 44], [73, 30]]),
      prop('ball', 8, 14, { variant: 3 }),
      prop('paintCan', 50, 6, { variant: 1 }), prop('paintCan', 53, 8, { variant: 2 }),
      prop('trowel', 40, 70, { rot: 0.2 }),
      prop('flowerpotTipped', 92, 66, { rot: 1 }),
      prop('stump', 90, 34),
      prop('wateringCan', 12, 44, { rot: 1.3 }),
      ...props('rock', [[30, 46], [70, 40], [60, 20], [40, 56], [20, 24], [84, 28]]),
      ...props('toyBlock', [[27, 34, 0.4], [54, 58, 0.2], [74, 48, 0.8], [68, 9, 0.1]]),
      ...props('mushroom', [[58, 71], [4, 38], [96, 40]]),
      ...strew(['clover', 'grassTuft', 'daisy', 'leaf'], 331, 2, 2, 96, 72, 120),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'gunnest', 'barricade', 'tower'],
    units: ['worker', 'trooper', 'scout', 'medic', 'gunner', 'lobber'],
    upgrades: ['locker'],
    unitCap: 46,
    lighting: 'afternoon',
  },
  start: {
    plastic: 420,
    power: 0,
    camera: at(17, 59),
    units: [
      { unit: 'worker', x: 14, y: 66, count: 6 },
      { unit: 'trooper', x: 22, y: 56, count: 7 },
      { unit: 'medic', x: 20, y: 58 },
      { unit: 'worker', x: 88, y: 7, count: 4, faction: 'tan' },
      { unit: 'trooper', x: 80, y: 18, count: 4, faction: 'tan', facing: 2.4 },
      tan('trooper', 34, 14, 3, 6, { facing: 2 }),
      tan('trooper', 71, 60, 3, 6),
      { unit: 'antSoldier', x: 52, y: 47, count: 2, guard: { radius: 5 } },
    ],
    buildings: [
      { building: 'hq', tx: 9, ty: 58 },
      { building: 'barracks', tx: 16, ty: 62 },
      { building: 'depot', tx: 22, ty: 65 },
      { building: 'hq', tx: 86, ty: 11, faction: 'tan', tag: 'shed-post' },
      { building: 'barracks', tx: 80, ty: 8, faction: 'tan' },
      { building: 'gunnest', tx: 78, ty: 16, faction: 'tan' }, { building: 'gunnest', tx: 84, ty: 21, faction: 'tan' },
      { building: 'burrow', tx: 50, ty: 49, tag: 'biters' },
    ],
    nodes: [
      { node: 'toyRobot', x: 6, y: 66, amount: 1500 },
      { node: 'toyTruck', x: 20, y: 70, amount: 1600 },
      { node: 'toyCastle', x: 16, y: 38, amount: 1800 },
      { node: 'toyTruck', x: 93, y: 8, amount: 2000 },
      { node: 'toyCastle', x: 84, y: 38, amount: 1600 },
      { node: 'crumbs', x: 46, y: 58, amount: 400 },
    ],
  },
  zones: [
    { id: 'top', label: 'Top landing', x: 33, y: 14, radius: 5, capturable: true, captureTime: 7, supply: { plastic: 10, every: 6 } },
    { id: 'middle', label: 'Middle landing', x: 51, y: 38, radius: 5, capturable: true, captureTime: 7, supply: { plastic: 10, every: 6 } },
    { id: 'bottom', label: 'Bottom landing', x: 71, y: 61, radius: 5, capturable: true, captureTime: 7, supply: { plastic: 10, every: 6 } },
  ],
  tan: {
    plastic: 350,
    power: 0,
    rules: { units: ['worker', 'trooper', 'gunner', 'medic'], upgrades: ['locker'], unitCap: 28 },
    commander: { style: 'garrison', firstAttack: 165, interval: 85, size: 5, growth: 1, maxSize: 12, mix: ['trooper', 'gunner', 'medic'] },
  },
  ants: { waves: [], foragersPerNest: 2, garrison: { antSoldier: 3 } },
  objectives: [
    { id: 'locker', kind: 'upgrade', upgrade: 'locker', count: 1, text: 'Fit a Specialist Locker', hint: 'Select the Barracks. The Locker opens the racks for Rattlers and Lobbers.' },
    { id: 'rattlers', kind: 'train', unit: 'gunner', count: 2, text: 'Train two Rattlers', after: ['locker'], hint: 'Slow on their feet and very hard to get past.' },
    { id: 'take', kind: 'capture', zones: ['top', 'middle', 'bottom'], text: 'Take the three landings', hint: 'Stand in the ring until the flag is yours. From then on it pays you.' },
    { id: 'hold', kind: 'hold', zones: ['top', 'middle', 'bottom'], seconds: 120, text: 'Hold all three landings at once', hint: 'Every second with three green flags counts, even with a break in between.' },
    { id: 'biters', kind: 'destroy', tag: 'biters', count: 1, optional: true, text: 'Close the nest by the middle landing', hint: 'Lobbers reach the entrance from outside the Biters\' patience.' },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'The Command Post is gone, and somebody is rolling marbles through it.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Three landings, all of them good plastic. We take them, we keep them, we get rich. What could possibly come down that rail.' }] },
    { id: 'ants', when: { kind: 'time', at: 40 }, do: [{ kind: 'message', speaker: 'scout', text: 'Careful in the middle. There is a nest under the second landing, and those ones have a temper. They went for a tan patrol just now. I enjoyed it.' }, { kind: 'ping', x: 51, y: 50 }] },
    { id: 'first', when: { kind: 'zoneOwner', zone: 'middle', owner: 'player' }, do: [{ kind: 'message', speaker: 'rival', text: 'The middle one was mine this morning, Resin. It will be mine again by tea.', tone: 'warning' }] },
    { id: 'three', when: { kind: 'objective', id: 'take', delay: 1 }, do: [{ kind: 'message', speaker: 'command', text: 'Three green flags. Dig in and do not run after anybody. They will come to us.', tone: 'success' }] },
  ],
  tips: [
    { id: 'locker', text: 'Select the Barracks and fit the Specialist Locker. New soldiers appear in its list.', when: { kind: 'time', at: 8 }, until: { kind: 'objective', id: 'locker' } },
    { id: 'hold', text: 'Press H to make a squad hold its position. It will not chase anybody out of the ring.', keys: ['H'], when: { kind: 'objective', id: 'take' }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 660,
};
