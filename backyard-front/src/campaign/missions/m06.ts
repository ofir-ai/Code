import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * Worn ground under the garden bench. A fallen plank splits the map from north
 * to south; its only gap is packed with dirt, and the outpost sits behind it.
 */
export const mission06: MissionDef = {
  id: 6,
  title: 'Under the Bench',
  focus: 'Vehicles',
  briefing: {
    situation:
      'Lieutenant Mold and four soldiers hold a small outpost at the far end of the garden bench. The ants packed the only gap in the fallen plank with dirt, and our rifles only dust it.',
    orders: [
      'Build a Battery Station and a Workshop.',
      'Assemble a Windup Tank.',
      'Clear at least two Dirt Mounds from the gap, with a cannon or with a Toy Dozer.',
      'Drive a tank to the outpost.',
    ],
    advice: [
      'The Workshop and the tank both need power. Haulers can also carry charge home from the old battery pack.',
      'The Toy Dozer comes from the Command Post. It shovels dirt, and it builds more than twice as fast as a Hauler. It does not fight.',
      'The outpost can hold for a good ten minutes. It cannot hold for twenty.',
      'A tank is strong, not lonely. Send rifles along to keep the Biters off its key.',
    ],
  },
  debrief:
    'The road is open. Lieutenant Mold shook the tank by the barrel. It takes nineteen turns of the key to cross the bench, and the crew has asked for a second key.',
  map: {
    width: 88,
    height: 72,
    seed: 66,
    base: 'lawn',
    backdrop: 'house',
    patches: [
      { surface: 'dirt', shape: 'rect', x: 16, y: 14, w: 58, h: 44, rough: 2.4 },
      { surface: 'stone', shape: 'circle', x: 34, y: 34, r: 4, rough: 0.6 },
      { surface: 'stone', shape: 'circle', x: 57, y: 33, r: 4.5, rough: 0.6 },
      { surface: 'stone', shape: 'circle', x: 68, y: 40, r: 4, rough: 0.6 },
      { surface: 'dirt', shape: 'circle', x: 14, y: 48, r: 10, rough: 1.6 },
      { surface: 'patio', shape: 'rect', x: 66, y: 18, w: 14, h: 13, rough: 0 },
      { surface: 'moss', shape: 'circle', x: 30, y: 6, r: 5 },
      { surface: 'tallgrass', shape: 'circle', x: 60, y: 65, r: 5, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 28, y: 66, r: 4, rough: 1.5 },
    ],
    hills: [
      { x: 8, y: 10, r: 10, height: 1.2 },
      { x: 82, y: 62, r: 10, height: 1.1 },
      { x: 34, y: 34, r: 7, height: 0.4 },
    ],
    hoses: [],
    props: [
      ...wall('log', 46, 1, 46, 30, 2, 10),
      ...wall('log', 46, 39, 46, 71, 2, 11),
      prop('benchSeat', 45, 36, { w: 54, h: 38 }),
      ...props('benchLeg', [[25, 19], [67, 14.5], [25, 55], [67, 55]], 1.6),
      prop('boot', 33, 47, { rot: 0.7 }),
      prop('ball', 58, 47, { variant: 1 }),
      prop('stick', 38, 25, { rot: -0.4, w: 7 }),
      prop('stick', 55, 23, { rot: 0.9, w: 6 }),
      prop('crayon', 32, 41, { rot: 0.3, variant: 3 }),
      ...props('toyBlock', [[38, 38, 0.4], [54, 38.5, -0.2], [54, 29, 0.6], [79, 34, 0.1]]),
      ...props('acorn', [[29, 28], [40, 52], [61, 27], [72, 48]]),
      ...props('pebble', [[17, 28], [9, 33], [51, 52], [77, 44], [63, 36]]),
      ...props('rock', [[18, 6], [6, 62], [84, 14], [52, 8]]),
      ...strew(['leaf', 'twig', 'bottleCap', 'petal'], 61, 18, 15, 54, 42, 34),
      ...strew(['clover', 'daisy', 'grassTuft'], 62, 2, 58, 84, 12, 24),
      ...strew(['clover', 'daisy', 'grassTuft'], 63, 2, 2, 84, 11, 22),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'tank', 'dozer'],
    upgrades: ['locker'],
    unitCap: 44,
    lighting: 'afternoon',
  },
  start: {
    plastic: 320,
    power: 0,
    camera: at(15, 48),
    units: [
      { unit: 'worker', x: 17, y: 52, count: 4 },
      { unit: 'trooper', x: 20, y: 44, count: 5, tag: 'squad' },
      { unit: 'trooper', x: 69, y: 27, count: 4, faction: 'ally', tag: 'garrison' },
      // Behind the plug, between the gap and the outpost.
      { unit: 'antSoldier', x: 57, y: 37, count: 6, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 61, y: 41, count: 3, guard: { radius: 8 } },
      { unit: 'antMajor', x: 60, y: 36, guard: { radius: 8 } },
    ],
    buildings: [
      { building: 'hq', tx: 11, ty: 47 },
      { building: 'barracks', tx: 11, ty: 39 },
      { building: 'mound', tx: 45, ty: 30, tag: 'plug' },
      { building: 'mound', tx: 45, ty: 33, tag: 'plug' },
      { building: 'mound', tx: 45, ty: 36, tag: 'plug' },
      { building: 'outpost', tx: 73, ty: 21, faction: 'ally', tag: 'outpost' },
      { building: 'gunnest', tx: 74, ty: 28, faction: 'ally', tag: 'outpost-gun' },
      { building: 'burrow', tx: 6, ty: 6, tag: 'west-burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 20.5, y: 48, amount: 1900 },
      { node: 'toyRobot', x: 7, y: 56, amount: 1300 },
      { node: 'batteryPack', x: 15, y: 58, amount: 240 },
      { node: 'toyCastle', x: 34, y: 20, amount: 2000 },
      { node: 'crumbs', x: 18, y: 13, amount: 260 },
      { node: 'crumbs', x: 38, y: 12, amount: 200 },
    ],
  },
  zones: [{ id: 'outpost', label: 'Outpost', x: 71, y: 28, radius: 6 }],
  ants: {
    foragersPerNest: 3,
    garrison: { antSoldier: 2 },
    waves: [
      { id: 'west-1', label: 'Raid from the west', at: 120, warning: 25, from: at(10, 12), units: { antSoldier: 4 }, via: [at(16, 24)], target: 'hq' },
      { id: 'west-2', label: 'Raid from the west', at: 200, warning: 25, from: at(10, 12), units: { antSoldier: 5, antSpitter: 1 }, via: [at(26, 28)], target: 'hq' },
      { id: 'west-3', label: 'Raid from the west', at: 290, warning: 25, major: true, from: at(10, 12), units: { antSoldier: 6, antSpitter: 2 }, via: [at(16, 24)], target: 'hq', repeat: { every: 130, growth: 1.1, times: 8 } },
      { id: 'east-1', label: 'Attack on the outpost', at: 150, warning: 20, from: at(84, 64), units: { antSoldier: 4 }, target: { tag: 'outpost' } },
      { id: 'east-2', label: 'Attack on the outpost', at: 300, warning: 20, from: at(84, 64), units: { antSoldier: 5, antSpitter: 1 }, target: { tag: 'outpost' } },
      { id: 'east-3', label: 'Attack on the outpost', at: 580, warning: 25, major: true, from: at(84, 64), units: { antSoldier: 7, antSpitter: 2 }, target: { tag: 'outpost' }, repeat: { every: 150, growth: 1.35, times: 6 } },
    ],
  },
  objectives: [
    { id: 'power', kind: 'build', building: 'power', count: 1, text: 'Build a Battery Station', hint: 'It charges on its own. A second one doubles the pace.' },
    { id: 'workshop', kind: 'build', building: 'workshop', count: 1, text: 'Build a Workshop', after: ['power'], hint: 'Needs 40 power. Send a Hauler to the battery pack if you are in a hurry.' },
    { id: 'tank', kind: 'train', unit: 'tank', count: 1, text: 'Assemble a Windup Tank', after: ['workshop'], hint: 'Select the Workshop and press Q.' },
    { id: 'mounds', kind: 'destroy', tag: 'plug', count: 2, text: 'Clear two Dirt Mounds from the gap', hint: 'Select a tank or a Toy Dozer and right-click a mound. There are ants waiting behind it.', markers: [at(43, 34.5)] },
    { id: 'relief', kind: 'reach', zone: 'outpost', unit: 'tank', count: 1, text: 'Drive a tank to the outpost', after: ['mounds'], hint: 'Take riflemen along. The last stretch is open ground.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The Command Post was lost. There is nobody left to wind the key.' },
    { kind: 'buildingLost', tag: 'outpost', reason: 'The outpost was overrun before the road was open.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'Mold here. We are fine. We are surrounded, but fine. Take your time, within reason.' }] },
    { id: 'why', when: { kind: 'time', at: 12 }, do: [{ kind: 'message', speaker: 'engineer', text: 'That dirt is packed solid. The Toy Dozer can shovel it, but it will not argue with what is behind it. For that we need a tank, and a tank needs a Workshop and power.' }] },
    { id: 'power-up', when: { kind: 'objective', id: 'power', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'We have power. Do not lick anything. Workshop next.' }] },
    { id: 'tank-up', when: { kind: 'objective', id: 'tank', delay: 1 }, do: [{ kind: 'message', speaker: 'command', text: 'Now that is a sight I like. Take it to the gap. Nobody shoots at dirt unless told to, so right-click a mound.', tone: 'success' }, { kind: 'ping', x: 44, y: 34.5 }] },
    { id: 'second-raid', when: { kind: 'time', at: 176 }, do: [{ kind: 'message', speaker: 'scout', text: 'Another raid from the north-west. This one brings Spitters. Keep someone at home while you tinker.', tone: 'warning' }] },
    { id: 'worry', when: { kind: 'time', at: 556 }, do: [{ kind: 'message', speaker: 'field', text: 'About taking your time: I would like to revise that. They are coming in earnest now.', tone: 'warning' }] },
    {
      id: 'open', when: { kind: 'objective', id: 'mounds', delay: 1 },
      do: [
        { kind: 'reveal', x: 71, y: 28, radius: 8, seconds: 60 },
        { kind: 'message', speaker: 'field', text: 'I can see daylight through the plank. Follow the paving stones, we are at the end.', tone: 'success' },
      ],
    },
  ],
  tips: [
    { id: 'battery', text: 'Blue is power. Right-click the battery pack with a Hauler to bring charge home.', keys: ['Right Click'], when: { kind: 'time', at: 20 }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'dozer', text: 'Select the Command Post and press R for a Toy Dozer. It builds fast and clears dirt.', keys: ['R'], when: { kind: 'time', at: 45 }, until: { kind: 'seconds', seconds: 15 } },
    { id: 'mound', text: 'Mounds are only attacked on your order: select the tank or a Toy Dozer and right-click the Dirt Mound.', keys: ['Right Click'], when: { kind: 'objective', id: 'tank' }, until: { kind: 'objective', id: 'mounds' } },
    { id: 'tank-repair', text: 'Haulers repair tanks too: right-click a damaged one.', keys: ['Right Click'], when: { kind: 'objective', id: 'mounds' }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 600,
};
