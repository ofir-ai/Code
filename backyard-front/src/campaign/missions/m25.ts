import type { MissionDef, UnitSpawn } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

const tan = (unit: UnitSpawn['unit'], x: number, y: number, count: number, radius = 6): UnitSpawn => ({ unit, x, y, count, faction: 'tan', guard: { radius }, facing: 2.4 });

/**
 * The playroom. Three Tan posts, each defended in its own way: mines in the
 * north-west, armour in the south-east, a fort of blocks in the north-east.
 * The toy box everybody came out of stands in the middle.
 */
export const mission25: MissionDef = {
  id: 25,
  title: 'One Toy Box',
  focus: 'Finale',
  briefing: {
    situation:
      'So this is where we come from. The toy box stands in the middle of the playroom with the lid open, and there are still soldiers in it, wrapped in paper, no colour rubbed off yet. Colonel Umber wants them. The Tan army holds three posts around the room and a fort of building blocks with a flag on it. The power is out, thanks to us. It ends today.',
    orders: [
      'Take the toy box before Colonel Umber does.',
      'Destroy the post at the bookshelf and the post at the race track.',
      'Break the block fort and destroy the last Tan Command Post.',
    ],
    advice: [
      'The bookshelf is ringed with mines. Send Sweepers, Dash or Mold ahead.',
      'The race track belongs to their tanks. Corkers, Sky Zappers and mines of your own will slow them down.',
      'The fort has two gates and thick walls. Thumpers and Marble Mortars do not need gates.',
      'Whoever holds the toy box gets fresh soldiers and a steady pile of plastic.',
      'All three heroes are here. Losing one hurts, but the Command Post can call them back.',
    ],
  },
  debrief:
    'Colonel Umber came out of the fort last, alone, and gave up the flag. Colonel Resin looked at it for a long time. Then they both looked at the toy box, at the print on the lid, and at the picture under it: green and tan, in one row, all facing the same way. By evening everybody was back inside, and it was not even crowded. Somebody closed the lid. Somebody will open it again. That is the good thing about toys.',
  map: {
    width: 122,
    height: 94,
    seed: 125,
    base: 'carpet',
    backdrop: 'playroom',
    patches: [
      { surface: 'rug', shape: 'circle', x: 60, y: 47, r: 13, rough: 0 },
      { surface: 'rug', shape: 'rect', x: 5, y: 68, w: 26, h: 21, rough: 0 },
      { surface: 'wood', shape: 'rect', x: 0, y: 0, w: 122, h: 6, rough: 0 },
      { surface: 'tile', shape: 'path', points: [at(84, 88), at(84, 72), at(94, 64), at(112, 66), at(116, 78), at(108, 88), at(94, 90), at(84, 88)], width: 5, rough: 0 },
      { surface: 'wood', shape: 'rect', x: 4, y: 6, w: 28, h: 20, rough: 0 },
    ],
    hills: [],
    hoses: [{ points: [at(0, 48), at(8, 50), at(16, 47), at(24, 49)], color: 'cable' }],
    props: [
      // The toy box: four walls of crates with the lid leaning on them.
      ...wall('crate', 55, 38.5, 65, 38.5, 2.4, 10),
      prop('ball', 71, 41, { variant: 0 }),
      prop('blockTower', 52, 40), prop('blockTower', 68, 37),
      // The fort in the north-east, with a gate in the west and one in the south.
      ...wall('blockWall', 86, 28, 96, 28, 2, 5),
      ...wall('blockWall', 104, 28, 119, 28, 2, 5),
      ...wall('blockWall', 86, 3, 86, 11, 2, 4),
      ...wall('blockWall', 86, 19, 86, 28, 2, 5),
      prop('blockTower', 86, 12.6), prop('blockTower', 86, 17.6), prop('blockTower', 97.6, 28), prop('blockTower', 102.6, 28),
      // The bookshelf.
      ...wall('shelf', 6, 27, 20, 27, 2.4, 14),
      prop('book', 34, 8, { rot: 0.2, variant: 0 }), prop('book', 36, 20, { rot: 1.1, variant: 2 }), prop('book', 28, 30, { rot: 0.5, variant: 3 }), prop('book', 44, 14, { rot: 0.8, variant: 1 }),
      // The race track.
      prop('toyTrain', 100, 77, { rot: 0.2, variant: 1 }),
      prop('mug', 78, 64, { variant: 2 }),
      ...props('domino', [[80, 78, 0.1], [80, 80, 0.1], [80, 82, 0.1], [90, 60, 1.2], [92, 59.4, 1.3]]),
      // In between.
      prop('cushion', 38, 60, { rot: 0.4, variant: 0 }), prop('cushion', 74, 22, { rot: 0.9, variant: 2 }), prop('cushion', 102, 44, { rot: 0.2, variant: 1 }),
      prop('yarn', 22, 40, { variant: 0 }), prop('yarn', 58, 70, { variant: 2 }),
      prop('slipper', 46, 82, { rot: 0.6, variant: 1 }),
      ...wall('blockWall', 40, 44, 48, 50, 2, 5),
      ...wall('blockWall', 72, 52, 80, 46, 2, 5),
      prop('blockTower', 60, 26), prop('blockTower', 34, 48),
      ...props('toyBlock', [[52, 22, 0.3], [66, 60, 0.7], [44, 34, 0.1], [90, 38, 0.6], [30, 66, 0.4], [68, 78, 0.9]]),
      ...props('dice', [[48, 60, 0.3], [78, 34, 0.8], [36, 36, 0.5], [108, 52, 0.2]]),
      ...props('crayon', [[54, 58, 0.5], [70, 68, 1.4], [32, 56, 2.1], [84, 44, 0.8], [50, 30, 1.0]]),
      ...props('marble', [[46, 40], [74, 58], [62, 82], [40, 26], [96, 52]]),
      ...strew(['paperclip', 'dust', 'bottleCap', 'dust'], 251, 2, 7, 118, 84, 80),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'scrapHauler', 'dozer', 'tank', 'buggy', 'halftrack', 'mortar', 'helicopter', 'stickerLayer', 'popbot', 'sprue', 'dash', 'mold'],
    upgrades: ['annex', 'mast', 'locker', 'gearworks', 'arcCoil', 'skyZapper'],
    support: ['airmail', 'flare'],
    unitCap: 80,
    lighting: 'morning',
  },
  start: {
    plastic: 1100,
    power: 180,
    camera: at(18, 78),
    units: [
      { unit: 'worker', x: 14, y: 85, count: 8 },
      { unit: 'scrapHauler', x: 24, y: 86 },
      { unit: 'sprue', x: 26, y: 72 }, { unit: 'dash', x: 28, y: 74 }, { unit: 'mold', x: 26, y: 76 },
      { unit: 'trooper', x: 29, y: 70, count: 6 },
      { unit: 'gunner', x: 31, y: 74, count: 2 },
      { unit: 'rocketeer', x: 30, y: 77, count: 2 },
      { unit: 'medic', x: 25, y: 79, count: 2 },
      { unit: 'sweeper', x: 23, y: 71, count: 2 },
      // The fort: Colonel Umber and most of the Tan army.
      { unit: 'worker', x: 110, y: 6, count: 6, faction: 'tan' },
      { unit: 'trooper', x: 100, y: 21, count: 5, faction: 'tan' },
      { unit: 'gunner', x: 94, y: 14, count: 2, faction: 'tan' },
      { unit: 'sprue', x: 92, y: 16, faction: 'tan', guard: { radius: 7 }, facing: 2.4 }, { unit: 'dash', x: 101, y: 17, faction: 'tan', guard: { radius: 5 }, facing: 2.4 }, { unit: 'mold', x: 99, y: 24, faction: 'tan', guard: { radius: 6 }, facing: 2.4 },
      tan('trooper', 91, 15, 5, 5), tan('trooper', 100, 24, 4, 5), tan('rocketeer', 95, 17, 2, 5), tan('gunner', 92, 20, 2, 5),
      tan('thumper', 108, 20, 1, 3), tan('marksman', 96, 20, 1, 3), tan('medic', 98, 18, 1, 4), { unit: 'tank', x: 92, y: 24, count: 2, faction: 'tan', guard: { radius: 6 }, facing: 2.4 },
      // The bookshelf: mines, and people who sit behind them.
      tan('marksman', 14, 20, 2, 4), tan('trooper', 25, 16, 5, 6), tan('gunner', 24, 22, 2, 5), tan('thumper', 10, 11, 1, 4), tan('rocketeer', 20, 21, 1, 5), tan('medic', 18, 18, 1, 4),
      // The race track: wheels.
      { unit: 'tank', x: 90, y: 72, count: 2, faction: 'tan', patrol: [at(84, 80), at(96, 64), at(112, 68)] },
      { unit: 'buggy', x: 104, y: 84, faction: 'tan', guard: { radius: 6 }, tag: 'racer' },
      { unit: 'halftrack', x: 96, y: 82, faction: 'tan', guard: { radius: 6 }, facing: 3 },
      { unit: 'tank', x: 106, y: 66, faction: 'tan', guard: { radius: 7 }, facing: 3 }, { unit: 'mortar', x: 105, y: 74, faction: 'tan', guard: { radius: 4 }, facing: 3 },
      tan('trooper', 95, 70, 5, 6), tan('rocketeer', 91, 77, 1, 5), tan('gunner', 93, 66, 1, 5), tan('medic', 99, 74, 1, 4),
      // Already on their way to the toy box.
      tan('trooper', 62, 44, 6, 6), tan('gunner', 64, 49, 2, 5), tan('rocketeer', 61, 50, 2, 5), tan('medic', 65, 46, 1, 4),
    ],
    buildings: [
      { building: 'hq', tx: 14, ty: 76, upgrades: ['annex'] },
      { building: 'barracks', tx: 21, ty: 80, upgrades: ['locker'] },
      { building: 'power', tx: 9, ty: 74 },
      { building: 'hq', tx: 104, ty: 11, faction: 'tan', tag: 'fort', upgrades: ['annex'] },
      { building: 'barracks', tx: 97, ty: 8, faction: 'tan', upgrades: ['locker'] },
      { building: 'power', tx: 112, ty: 12, faction: 'tan' },
      { building: 'workshop', tx: 103, ty: 19, faction: 'tan' },
      { building: 'gunnest', tx: 89, ty: 11, faction: 'tan' }, { building: 'gunnest', tx: 95, ty: 23, faction: 'tan' }, { building: 'tower', tx: 89, ty: 21, faction: 'tan' },
      { building: 'bunker', tx: 90, ty: 17, faction: 'tan' }, { building: 'gunnest', tx: 104, ty: 25, faction: 'tan' }, { building: 'power', tx: 112, ty: 16, faction: 'tan' },
      { building: 'hq', tx: 12, ty: 13, faction: 'tan', tag: 'shelf' },
      { building: 'gunnest', tx: 22, ty: 18, faction: 'tan' }, { building: 'gunnest', tx: 16, ty: 21, faction: 'tan' }, { building: 'bunker', tx: 21, ty: 10, faction: 'tan' },
      { building: 'hq', tx: 100, ty: 69, faction: 'tan', tag: 'track' },
      { building: 'gunnest', tx: 94, ty: 74, faction: 'tan' }, { building: 'gunnest', tx: 97, ty: 66, faction: 'tan' }, { building: 'bunker', tx: 95, ty: 79, faction: 'tan' },
    ],
    nodes: [
      { node: 'toyRobot', x: 8, y: 81, amount: 2800 },
      { node: 'toyTruck', x: 19, y: 88, amount: 2800 },
      { node: 'batteryPack', x: 7, y: 87.5, amount: 1800 },
      { node: 'toyCastle', x: 37, y: 74, amount: 3400 },
      { node: 'toyTruck', x: 12, y: 58, amount: 1700 },
      { node: 'toyTruck', x: 113, y: 5, amount: 1500 },
      { node: 'toyRobot', x: 114, y: 20, amount: 1400 },
      { node: 'batteryPack', x: 106, y: 4, amount: 1200 },
      { node: 'toyCastle', x: 60, y: 14, amount: 2400 },
      { node: 'toyCastle', x: 72, y: 84, amount: 2400 },
      { node: 'toyRobot', x: 112, y: 40, amount: 1700 },
    ],
    mines: [[28, 12], [29.5, 15], [31, 18], [28.5, 20.5], [30.5, 23], [26.5, 25], [24, 26], [33, 13], [33.5, 21], [27, 9]].map(([x, y]) => ({ x, y })),
  },
  zones: [
    { id: 'box', label: 'Toy box', x: 60, y: 46, radius: 5.5, capturable: true, captureTime: 9, supply: { plastic: 30, every: 6 } },
  ],
  tan: { plastic: 300, power: 120, rules: { unitCap: 82 }, commander: { style: 'full', firstAttack: 300, interval: 170, size: 8, growth: 1.3, maxSize: 16 } },
  ants: { waves: [] },
  objectives: [
    { id: 'box', kind: 'capture', zones: ['box'], text: 'Take the toy box', hint: 'In the middle of the room. Fresh soldiers are waiting inside.' },
    { id: 'shelf', kind: 'destroy', tag: 'shelf', count: 1, text: 'Destroy the post at the bookshelf', hint: 'North-west. The floor in front of it is mined.' },
    { id: 'track', kind: 'destroy', tag: 'track', count: 1, text: 'Destroy the post at the race track', hint: 'South-east. Bring Corkers for the tanks.' },
    { id: 'conquer', kind: 'conquer', text: 'Break the block fort', hint: 'North-east. One gate in the west wall, one in the south wall.', after: ['shelf', 'track'], markers: [at(106, 13)] },
    { id: 'racer', kind: 'destroy', tag: 'racer', count: 1, optional: true, text: 'Tow away the race car', hint: 'The buggy at the race track patches up everything with wheels.' },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'Our last Command Post has fallen, and the lid of the toy box is closing.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'All of us in one room. Sprue, Dash, Mold, everybody who ever stood on a windowsill. Look at that box, soldiers. That is home. Let us go and get it.' }] },
    { id: 'umber', when: { kind: 'time', at: 40 }, do: [{ kind: 'message', speaker: 'rival', text: 'Resin. You are the first thing I remember. You were standing on my foot. The box is ours.', tone: 'warning' }, { kind: 'ping', x: 60, y: 46 }] },
    {
      id: 'fresh', when: { kind: 'objective', id: 'box', delay: 2 },
      do: [
        { kind: 'spawnUnits', units: [{ unit: 'trooper', x: 57, y: 43, count: 6 }, { unit: 'gunner', x: 62, y: 43, count: 2 }, { unit: 'marksman', x: 65, y: 44, count: 2 }] },
        { kind: 'message', speaker: 'engineer', text: 'Ten new ones, still in the paper! They want to know which side they are on. I said: the one that opened the box.', tone: 'success' },
        { kind: 'ping', x: 60, y: 44 },
      ],
    },
    { id: 'shelf', when: { kind: 'destroyed', tag: 'shelf' }, do: [{ kind: 'message', speaker: 'scout', text: 'The bookshelf is ours. Two of theirs put down their rifles and asked for something to read.', tone: 'success' }, { kind: 'grant', plastic: 300 }] },
    { id: 'track', when: { kind: 'destroyed', tag: 'track' }, do: [{ kind: 'message', speaker: 'field', text: 'Race track cleared. I drove one lap. For science.', tone: 'success' }, { kind: 'grant', plastic: 300 }] },
    {
      id: 'rows', when: { kind: 'any', of: [{ kind: 'all', of: [{ kind: 'destroyed', tag: 'shelf' }, { kind: 'destroyed', tag: 'track' }] }, { kind: 'time', at: 840 }] },
      do: [
        { kind: 'spawnUnits', units: [
          { unit: 'antSoldier', x: 58, y: 88, count: 10, faction: 'ally', patrol: [at(64, 62), at(78, 38), at(82, 15), at(92, 15)] },
          { unit: 'antMajor', x: 62, y: 88, count: 3, faction: 'ally', patrol: [at(64, 62), at(78, 38), at(82, 15), at(92, 15)] },
        ] },
        { kind: 'message', speaker: 'scout', text: 'Hold your fire! Under the door, in rows, the red ones from the garden. One of them is carrying a crumb. I think it is for us.', tone: 'success' },
        { kind: 'ping', x: 60, y: 86 },
      ],
    },
    { id: 'fort', when: { kind: 'all', of: [{ kind: 'destroyed', tag: 'shelf' }, { kind: 'destroyed', tag: 'track' }] }, do: [{ kind: 'message', speaker: 'rival', text: 'Two posts. You think I counted on posts? I have WALLS, Resin. I built them myself. Every colour.', tone: 'warning' }] },
  ],
  parTime: 1020,
};
