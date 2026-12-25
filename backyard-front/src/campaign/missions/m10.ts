import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * The vegetable bed: long planter rows with alleys between them. The squad
 * enters in the south-west, the way out is a paper boat in the north-east, and
 * three stranded groups are spread in between.
 */
export const mission10: MissionDef = {
  id: 10,
  title: 'The Rescue Run',
  focus: 'Rescue',
  briefing: {
    situation:
      'Three groups of our soldiers were cut off in the vegetable bed when the tomatoes were moved. They still send up flares. There is no base out here, no reinforcements, and only one boat out. It leaves in fourteen minutes.',
    orders: [
      'Find the three stranded groups, ten soldiers in all.',
      'Bring at least seven of them to the paper boat in the north-east.',
    ],
    advice: [
      'Every group you find fights on your side from that moment. The first is the closest.',
      'Your Skater can look down an alley before the squad walks into it.',
      'A Spring Half-Track goes with you. It keeps firing on the move, and it is the best answer we have to anything with wings.',
      'Do not leave anyone behind to hold ground. There is no ground worth holding.',
    ],
  },
  debrief:
    'The boat left with everyone aboard and one tomato. Captain Dash was asked how the soldiers survived. "Badly, but in good spirits."',
  map: {
    width: 114,
    height: 86,
    seed: 110,
    base: 'dirt',
    backdrop: 'garden',
    patches: [
      { surface: 'lawn', shape: 'rect', x: 0, y: 72, w: 114, h: 14, rough: 1.4 },
      { surface: 'mulch', shape: 'path', points: [at(6, 58), at(60, 58)], width: 7, rough: 1 },
      { surface: 'mulch', shape: 'path', points: [at(50, 40), at(108, 41)], width: 7, rough: 1 },
      { surface: 'mulch', shape: 'path', points: [at(6, 22), at(64, 22)], width: 7, rough: 1 },
      { surface: 'mud', shape: 'circle', x: 78, y: 59, r: 7, rough: 1.6 },
      { surface: 'mud', shape: 'circle', x: 22, y: 38, r: 6, rough: 1.6 },
      { surface: 'patio', shape: 'rect', x: 92, y: 0, w: 22, h: 24, rough: 0 },
      { surface: 'water', shape: 'rect', x: 105, y: 0, w: 9, h: 16, rough: 0.4 },
      { surface: 'tallgrass', shape: 'circle', x: 46, y: 78, r: 5, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 84, y: 80, r: 5, rough: 1.8 },
      { surface: 'moss', shape: 'circle', x: 12, y: 8, r: 6, rough: 1.4 },
    ],
    hills: [
      { x: 60, y: 8, r: 10, height: 1 },
      { x: 104, y: 60, r: 11, height: 1.3 },
      { x: 10, y: 40, r: 8, height: 0.8 },
    ],
    hoses: [{ points: [at(86, 86), at(88, 76), at(97, 71), at(114, 73)], color: 'yellow' }],
    props: [
      // Planter rows, each open at one end or in the middle.
      ...wall('planterBox', 8, 66, 50, 66, 3, 11),
      ...wall('planterBox', 60, 66, 76, 66, 3, 9),
      ...wall('planterBox', 26, 49, 66, 49, 3, 10),
      ...wall('planterBox', 78, 50, 104, 50, 3, 9),
      ...wall('planterBox', 34, 31, 58, 31, 3, 8),
      ...wall('planterBox', 70, 31, 106, 31, 3, 9),
      ...wall('planterBox', 12, 14, 46, 14, 3, 9),
      ...wall('planterBox', 74, 6, 74, 22, 3, 8),
      prop('flowerpotTipped', 66, 74, { rot: 0.4 }),
      prop('trowel', 86, 62, { rot: 0.7 }),
      prop('wateringCan', 14, 30, { rot: -0.4 }),
      prop('gnome', 98, 27),
      ...props('rock', [[70, 57], [20, 44], [62, 42], [30, 24], [96, 36], [108, 46]]),
      ...props('toyBlock', [[40, 55, 0.3], [84, 42, 0.5], [54, 25, -0.2], [97, 19, 0.2]]),
      ...props('pebble', [[16, 59], [52, 60], [74, 39], [10, 21], [66, 14], [84, 14]]),
      ...props('mushroom', [[9, 5], [15, 10], [7, 11]]),
      ...strew(['leaf', 'twig', 'petal', 'clover'], 101, 2, 2, 100, 68, 76),
      ...strew(['grassTuft', 'daisy', 'clover'], 102, 2, 73, 108, 11, 34),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'dusk' },
  start: {
    plastic: 0,
    power: 0,
    camera: at(10, 76),
    units: [
      { unit: 'trooper', x: 8, y: 75, count: 7, tag: 'squad' },
      { unit: 'medic', x: 7, y: 78, tag: 'squad' },
      { unit: 'scout', x: 14, y: 77, tag: 'squad' },
      { unit: 'halftrack', x: 11, y: 73, tag: 'squad' },
      // The stranded groups.
      { unit: 'trooper', x: 36, y: 53, count: 4, stranded: true, tag: 'stranded' },
      { unit: 'lobber', x: 90, y: 58, count: 2, stranded: true, tag: 'stranded' },
      { unit: 'medic', x: 92, y: 60, stranded: true, tag: 'stranded' },
      { unit: 'sprayer', x: 22, y: 19, count: 3, stranded: true, tag: 'stranded' },
      // Ants in the alleys.
      { unit: 'antSoldier', x: 44, y: 60, count: 5, guard: { radius: 8 } },
      { unit: 'antSoldier', x: 72, y: 60, count: 6, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 78, y: 56, count: 3, guard: { radius: 8 } },
      { unit: 'antSoldier', x: 28, y: 39, count: 7, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 24, y: 24, count: 2, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 30, y: 21, count: 5, guard: { radius: 8 } },
      { unit: 'antSoldier', x: 68, y: 40, count: 5, patrol: [at(60, 40), at(98, 41)] },
      { unit: 'antWinged', x: 72, y: 42, count: 3, guard: { radius: 8 } },
      { unit: 'antScout', x: 50, y: 22, count: 2, patrol: [at(36, 22), at(64, 24)] },
      { unit: 'antSoldier', x: 84, y: 20, count: 6, guard: { radius: 8 } },
      { unit: 'antMajor', x: 88, y: 20, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 87, y: 16, count: 2, guard: { radius: 8 } },
    ],
    buildings: [],
    nodes: [
      { node: 'crumbs', x: 56, y: 60, amount: 150 },
      { node: 'crumbs', x: 90, y: 38, amount: 150 },
    ],
  },
  zones: [{ id: 'boat', label: 'Paper boat', x: 98, y: 10, radius: 6 }],
  ants: {
    waves: [
      { id: 'tail-1', label: 'Pursuers', warning: 15, from: at(4, 60), units: { antSoldier: 7 }, target: { tag: 'squad' } },
      { id: 'tail-2', label: 'Pursuers', warning: 15, from: at(110, 66), units: { antSoldier: 6, antSpitter: 2, antWinged: 2 }, target: { tag: 'squad' } },
      { id: 'cut-off', label: 'Ambush at the patio', warning: 25, major: true, from: at(64, 3), units: { antSoldier: 10, antSpitter: 3, antWinged: 4 }, target: at(86, 17) },
    ],
  },
  objectives: [
    { id: 'find', kind: 'rescue', tag: 'stranded', count: 10, text: 'Find the three stranded groups', hint: 'Follow the flares. Walk right up to a group and it joins you.', markers: [at(39, 56), at(88, 60), at(18, 22)] },
    { id: 'boat', kind: 'reach', zone: 'boat', tag: 'stranded', count: 7, text: 'Bring seven rescued soldiers to the boat', hint: 'The boat is moored on the patio, in the north-east corner.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'stranded', minAlive: 7, reason: 'Too few of the stranded soldiers are left. The boat went home half empty.' },
    { kind: 'noUnits', reason: 'The rescue squad needs rescuing, and there is nobody left to send.' },
    { kind: 'timeout', seconds: 840, reason: 'The boat could not wait any longer and left without us.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Three flares, three groups. The nearest is just behind the first planter. Bring my people home.' }, { kind: 'reveal', x: 37, y: 54, radius: 5, seconds: 20 }, { kind: 'ping', x: 37, y: 54 }] },
    { id: 'one', when: { kind: 'rescued', tag: 'stranded' }, do: [{ kind: 'startWave', wave: 'tail-1' }, { kind: 'message', speaker: 'field', text: 'That is a relief. We have been eating radish for a week. The others are east past the mud, and north by the old watering can.', tone: 'success' }] },
    { id: 'pursuit', when: { kind: 'time', at: 100 }, do: [{ kind: 'startWave', wave: 'tail-2' }, { kind: 'message', speaker: 'scout', text: 'We are being followed. East side, half a dozen, and two of them have wings. Since when do ants have wings? Keep the Half-Track close.', tone: 'warning' }] },
    { id: 'hurry', when: { kind: 'time', at: 660 }, do: [{ kind: 'message', speaker: 'command', text: 'Three minutes until the boat casts off. If you were waiting for a sign to hurry, this is it.', tone: 'warning' }] },
    {
      id: 'all', when: { kind: 'objective', id: 'find', delay: 2 },
      do: [
        { kind: 'startWave', wave: 'cut-off' },
        { kind: 'reveal', x: 98, y: 10, radius: 7, seconds: 60 },
        { kind: 'ping', x: 98, y: 10 },
        { kind: 'message', speaker: 'command', text: 'That is everyone. Now run for the boat. The ants know where you are going, so go there with your rifles up.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'medic', text: 'Stop between fights. Patchers need a few quiet seconds to put everyone back together.', when: { kind: 'rescued', tag: 'stranded' }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 480,
};
