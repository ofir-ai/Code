import type { ConvoyDef, MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/** Reinforcements drive on their own; they only stop for ants. */
const ROAD = [at(86, 5), at(84, 14), at(76, 22), at(74, 31), at(66, 42), at(46, 47), at(32, 52), at(28, 60), at(36, 68), at(50, 73)];
const relief = (back: number): ConvoyDef => ({ path: [...ROAD.slice(0, -1), at(50 - back, 73 - back * 0.3)], escortRadius: 0, haltRadius: 5.5 });

/**
 * Two rows of planter boxes cut the terrace into three strips. Each row has a
 * single gap, on opposite sides, and friendly reinforcements must pass both.
 */
export const mission11: MissionDef = {
  id: 11,
  title: 'Planter Pass',
  focus: 'Crossings',
  briefing: {
    situation:
      'Two tanks and three trucks are on their way from the terrace door. Two rows of planters stand between them and us, each with one gap, and both gaps currently belong to the ants.',
    orders: [
      'Capture the South Crossing and the North Crossing.',
      'Keep both open while the column lines up, and until it is through.',
      'At least four of the five vehicles must reach the base.',
    ],
    advice: [
      'The column needs both crossings open for two minutes before it moves. Take them when you are ready to keep them.',
      'The ants use the strip between the planters. Soldiers in the middle can help at either gap.',
      'Zappers and Snap-Lid Bunkers shine at narrow gaps. The bunker needs a Toolbox Annex on the Command Post.',
      'The Workshop now builds the Spring Half-Track for escort duty and the Patch-Up Buggy, which mends vehicles while they wait.',
    ],
  },
  debrief:
    'The column rolled in with its horns on and one truck full of hats. The planters are now officially a road, with a sign and everything.',
  map: {
    width: 104,
    height: 92,
    seed: 111,
    base: 'patio',
    backdrop: 'patio',
    patches: [
      { surface: 'wood', shape: 'rect', x: 1, y: 64, w: 102, h: 27, rough: 0 },
      { surface: 'dirt', shape: 'circle', x: 56, y: 78, r: 11, rough: 1.4 },
      { surface: 'dirt', shape: 'path', points: ROAD, width: 4.5, rough: 0.9 },
      { surface: 'moss', shape: 'path', points: [at(2, 44), at(24, 41), at(50, 45), at(78, 47), at(102, 43)], width: 3 },
      { surface: 'water', shape: 'circle', x: 56, y: 37, r: 3.6, rough: 0.9 },
      { surface: 'dirt', shape: 'circle', x: 9, y: 44, r: 6, rough: 1.4 },
      { surface: 'lawn', shape: 'circle', x: 10, y: 10, r: 10, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 9, y: 9, r: 5, rough: 1.4 },
    ],
    hills: [
      { x: 9, y: 44, r: 8, height: 1 },
      { x: 56, y: 78, r: 13, height: 0.4, plateau: 0.6 },
      { x: 94, y: 45, r: 7, height: 0.6 },
    ],
    hoses: [],
    props: [
      // North row: gap x 70-78. South row: gap x 24-32.
      ...wall('planterBox', 0, 31, 70, 31, 4, 10),
      ...wall('planterBox', 78, 31, 104, 31, 4, 9),
      ...wall('planterBox', 0, 59, 24, 59, 4, 8),
      ...wall('planterBox', 32, 59, 104, 59, 4, 10),
      ...props('flowerpotSmall', [[67, 36], [82, 27], [21, 54], [38, 64]]),
      prop('flowerpot', 50, 14, { variant: 0, scale: 1.2 }),
      prop('flowerpot', 30, 18, { variant: 2 }),
      prop('flowerpotTipped', 92, 70, { rot: 0.3 }),
      prop('wateringCan', 66, 11, { rot: 0.5 }),
      prop('bucket', 14, 82, { variant: 3 }),
      ...props('brick', [[42, 40, 0.2], [60, 50, -0.4], [84, 38, 0.8], [24, 46, 1.2]]),
      ...props('toyBlock', [[44, 68, 0.3], [68, 68, 0.1], [20, 70, 0.7], [78, 80, 0.4]]),
      ...props('pebble', [[16, 37], [36, 36], [88, 50], [72, 52], [90, 16], [40, 24]]),
      ...props('rock', [[98, 38], [14, 50]]),
      ...strew(['leaf', 'petal', 'twig'], 111, 2, 2, 100, 88, 74),
      ...strew(['grassTuft', 'clover'], 112, 2, 2, 17, 17, 14),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'buggy', 'halftrack'],
    upgrades: ['annex', 'locker'],
    unitCap: 50,
    lighting: 'noon',
  },
  start: {
    plastic: 450,
    power: 40,
    camera: at(55, 76),
    units: [
      { unit: 'worker', x: 60, y: 83, count: 5 },
      { unit: 'trooper', x: 52, y: 70, count: 8, tag: 'squad' },
      { unit: 'medic', x: 57, y: 69, tag: 'squad' },
      { unit: 'antSoldier', x: 27, y: 57, count: 6, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 27, y: 53, count: 2, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 73, y: 32, count: 8, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 73, y: 27, count: 3, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 46, y: 47, count: 4, patrol: [at(30, 44), at(66, 46)] },
    ],
    buildings: [
      { building: 'hq', tx: 54, ty: 76 },
      { building: 'barracks', tx: 47, ty: 78, upgrades: ['locker'] },
      { building: 'burrow', tx: 6, ty: 40, tag: 'west-burrow' },
    ],
    nodes: [
      { node: 'toyCastle', x: 65, y: 80, amount: 3200 },
      { node: 'toyTruck', x: 56, y: 87, amount: 1300 },
      { node: 'batteryPack', x: 45, y: 85, amount: 300 },
      { node: 'toyRobot', x: 90, y: 47, amount: 900 },
      { node: 'crumbs', x: 20, y: 43, amount: 300 },
      { node: 'crumbs', x: 16, y: 25, amount: 200 },
    ],
  },
  zones: [
    { id: 'south', label: 'South Crossing', x: 28, y: 59, radius: 5, capturable: true, captureTime: 8, owner: 'ants' },
    { id: 'north', label: 'North Crossing', x: 74, y: 31, radius: 5, capturable: true, captureTime: 8, owner: 'ants' },
  ],
  ants: {
    foragersPerNest: 3,
    garrison: { antSoldier: 3, antSpitter: 1 },
    raids: { firstAt: 170, interval: 90, size: 4, growth: 0.7, maxSize: 9, mix: ['antSoldier', 'antSoldier', 'antSpitter'] },
    waves: [
      { id: 'middle-west', label: 'Attack on the South Crossing', warning: 20, from: at(12, 47), units: { antSoldier: 7, antSpitter: 2 }, target: at(28, 56) },
      { id: 'middle-east', label: 'Attack on the North Crossing', warning: 20, from: at(100, 46), units: { antSoldier: 7, antSpitter: 2 }, target: at(74, 34) },
      { id: 'ambush', label: 'Ambush on the column', warning: 20, major: true, from: at(12, 24), units: { antSoldier: 7, antSpitter: 2, antMajor: 1, antWinged: 3 }, via: [at(44, 24)], target: at(74, 28) },
      { id: 'last-push', label: 'Last push from the west', warning: 20, major: true, from: at(12, 47), units: { antSoldier: 9, antSpitter: 3 }, target: at(30, 54) },
      { id: 'wings', label: 'Raiders over the planters', warning: 15, from: at(12, 24), units: { antWinged: 4 }, target: { tag: 'relief' } },
    ],
  },
  objectives: [
    { id: 'capture', kind: 'capture', zones: ['south', 'north'], text: 'Capture both crossings', hint: 'The South Crossing is the closer one. Everything else lies behind it.' },
    { id: 'open', kind: 'hold', zones: ['south', 'north'], seconds: 120, text: 'Keep both crossings open while the column lines up', after: ['capture'], hint: 'The clock runs only while both are yours. Attacks come from the west, the east and the north.' },
    { id: 'column', kind: 'escort', tag: 'relief', count: 4, text: 'Get four vehicles through to the base', after: ['open'], hint: 'They took damage on the terrace, so have a Patch-Up Buggy meet them. They drive on their own and stop for ants. Keep both gaps and the road between them clear.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The base fell. The reinforcements turned around at the first planter.' },
    { kind: 'tagLost', tag: 'relief', minAlive: 4, reason: 'Too many vehicles were lost at the crossings. The rest of the column turned back.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Two tanks and three trucks at the terrace door, engines wound. They need two open gaps. Find me two open gaps.' }] },
    { id: 'south-ours', when: { kind: 'zoneOwner', zone: 'south', owner: 'player' }, do: [{ kind: 'message', speaker: 'scout', text: 'South Crossing is ours. The other one is on the far side, past the puddle. Mind the hole in the west, that is where they live.' }] },
    {
      id: 'both', when: { kind: 'objective', id: 'capture', delay: 2 },
      do: [
        { kind: 'startWave', wave: 'middle-west' },
        { kind: 'message', speaker: 'command', text: 'Both crossings open. The column needs two minutes to line up. Expect the ants to have opinions.', tone: 'success' },
      ],
    },
    {
      id: 'roll', when: { kind: 'objective', id: 'open', delay: 1 },
      do: [
        {
          kind: 'spawnUnits',
          units: [
            { unit: 'tank', x: 86, y: 6, faction: 'ally', tag: 'relief', hpFraction: 0.65, facing: 2, convoy: relief(0) },
            { unit: 'truck', x: 89, y: 5, faction: 'ally', tag: 'relief', hpFraction: 0.65, facing: 3, convoy: relief(3) },
            { unit: 'truck', x: 92, y: 5, faction: 'ally', tag: 'relief', hpFraction: 0.65, facing: 3, convoy: relief(6) },
            { unit: 'truck', x: 95, y: 5, faction: 'ally', tag: 'relief', hpFraction: 0.65, facing: 3, convoy: relief(9) },
            { unit: 'tank', x: 98, y: 5, faction: 'ally', tag: 'relief', hpFraction: 0.65, facing: 3, convoy: relief(12) },
          ],
        },
        { kind: 'ping', x: 88, y: 6 },
        { kind: 'message', speaker: 'field', text: 'Column leader to base: we are moving, a little dented. Please have the ants off the road. My drivers brake for ants, they are soft like that.' },
      ],
    },
    { id: 'wings', when: { kind: 'objective', id: 'open', delay: 28 }, do: [{ kind: 'startWave', wave: 'wings' }, { kind: 'message', speaker: 'field', text: 'Column leader here. Something is flying over the planters, and it is looking at my hats. Anyone with a gun that points up?', tone: 'warning' }] },
    {
      id: 'east-side', when: { kind: 'objective', id: 'capture', delay: 70 },
      do: [
        { kind: 'startWave', wave: 'middle-east' },
        { kind: 'message', speaker: 'scout', text: 'Now from the east as well, along the moss. The North Crossing will need company.', tone: 'warning' },
        { kind: 'ping', x: 96, y: 45, tone: 'warning' },
      ],
    },
    {
      id: 'last-push', when: { kind: 'objective', id: 'open', delay: 15 },
      do: [
        { kind: 'startWave', wave: 'last-push' },
        { kind: 'message', speaker: 'scout', text: 'They have seen the trucks. Everyone from the hole in the west is heading for the South Crossing.', tone: 'warning' },
        { kind: 'ping', x: 14, y: 47, tone: 'warning' },
      ],
    },
    {
      id: 'ambush', when: { kind: 'objective', id: 'capture', delay: 35 },
      do: [
        { kind: 'startWave', wave: 'ambush' },
        { kind: 'message', speaker: 'scout', text: 'Big pack north of the planters, with a Crusher. They want the North Crossing before the column gets there.', tone: 'warning' },
        { kind: 'ping', x: 40, y: 24, tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'buggy', text: 'At the Workshop, press E for a Patch-Up Buggy and R for a Spring Half-Track.', keys: ['E', 'R'], when: { kind: 'objective', id: 'capture' }, until: { kind: 'seconds', seconds: 15 } },
    { id: 'zapper', text: 'A Zapper (B, then Z) hits whole groups. Build it beside a crossing once you hold it.', keys: ['B', 'Z'], when: { kind: 'zoneOwner', zone: 'south', owner: 'player' }, until: { kind: 'seconds', seconds: 15 } },
  ],
  parTime: 600,
};
