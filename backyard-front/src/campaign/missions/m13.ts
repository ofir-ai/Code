import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * The anthill itself fills the middle of the map. Attacking it head-on is
 * hopeless for now; its three side entrances are not.
 */
export const mission13: MissionDef = {
  id: 13,
  title: 'The Anthill',
  focus: 'Assault',
  briefing: {
    situation:
      'This is where they live. The hill itself is too well defended, but every colony has side doors. Ours has three, and all of them keep sending ants to our door.',
    orders: [
      'Find and close the entrance by the fence, in the west.',
      'Find and close the entrance at the stone pile, in the east.',
      'Find and close the entrance under the roots, in the north-east.',
      'Fit a Workshop with the Gearworks: we need eyes in the air and something that shoots over a shield.',
      'Be home in time for the answer.',
    ],
    advice: [
      'Each entrance sends its own attacks. Close one and those attacks stop for good.',
      'Nest Guards stand at the doors now. Bullets bounce off their front plate. Attack from two sides, or drop Foam Mortar rounds on them.',
      'The Windup Helicopter sees what is behind the next hill. Some Spitters can aim at it: when they rear up, leave.',
      'Keep off the hill. The guard up there wakes up when you come close.',
      'When the last door shuts, everyone left has only one way to complain: the front. Keep guns at the base.',
    ],
  },
  debrief:
    'Three doors closed, one to go. The colony is now queueing at its own front gate, which the scouts describe as "extremely satisfying to watch".',
  map: {
    width: 114,
    height: 98,
    seed: 133,
    base: 'lawn',
    backdrop: 'hedge',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 56, y: 38, r: 22, rough: 3 },
      { surface: 'dirt', shape: 'circle', x: 52, y: 84, r: 13, rough: 1.8 },
      { surface: 'dirt', shape: 'path', points: [at(44, 80), at(28, 70), at(18, 54), at(16, 42)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(62, 82), at(80, 78), at(94, 72)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(96, 66), at(100, 48), at(97, 30), at(94, 20)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(16, 38), at(22, 22), at(38, 12), at(60, 10), at(84, 14)], width: 3.4 },
      { surface: 'stone', shape: 'circle', x: 97, y: 71, r: 7, rough: 1.2 },
      { surface: 'mulch', shape: 'circle', x: 95, y: 15, r: 9, rough: 1.6 },
      { surface: 'tallgrass', shape: 'circle', x: 30, y: 56, r: 6, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 82, y: 60, r: 6, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 12, y: 14, r: 7, rough: 1.8 },
      { surface: 'mud', shape: 'circle', x: 70, y: 68, r: 4.5, rough: 1.2 },
    ],
    hills: [
      { x: 56, y: 36, r: 24, height: 3.2, plateau: 0.25 },
      { x: 12, y: 38, r: 9, height: 0.9 },
      { x: 98, y: 72, r: 10, height: 1 },
      { x: 96, y: 14, r: 11, height: 1.2 },
      { x: 52, y: 85, r: 14, height: 0.4, plateau: 0.6 },
    ],
    hoses: [],
    props: [
      // Fence along the west edge, with the first entrance at its foot.
      ...wall('fence', 3.5, 24, 3.5, 58, 1.2, 9),
      ...wall('log', 26, 76, 36, 87, 1.6, 9),
      // Roots in the north-east.
      prop('stump', 106, 8, { scale: 1.4 }),
      ...wall('log', 84, 24, 90, 28, 1.6, 8),
      ...wall('log', 82, 6, 88, 4, 1.6, 8),
      // Stone pile in the east.
      ...props('rock', [[104, 65], [90, 65], [105, 77], [91, 78]], 1.2),
      ...props('rock', [[36, 60], [74, 58], [40, 20], [74, 18], [30, 34], [84, 40]]),
      prop('gnome', 28, 90, { variant: 3 }),
      prop('trowel', 66, 62, { rot: -0.5 }),
      prop('appleCore', 48, 62),
      prop('ball', 80, 90, { variant: 1 }),
      ...props('pebble', [[46, 70], [60, 72], [22, 48], [94, 56], [92, 38], [52, 12], [28, 16]]),
      ...props('mushroom', [[9, 60], [13, 63], [108, 30], [110, 34]]),
      ...props('pinecone', [[18, 82], [88, 86], [70, 6]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 131, 2, 60, 110, 36, 60),
      ...strew(['clover', 'grassTuft', 'leaf'], 132, 2, 2, 110, 14, 34),
      ...strew(['clover', 'grassTuft', 'daisy'], 133, 86, 16, 26, 46, 30),
      ...strew(['twig', 'leaf'], 134, 38, 20, 36, 36, 26),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'buggy', 'halftrack', 'helicopter', 'mortar'],
    upgrades: ['mast', 'gearworks', 'arcCoil', 'skyZapper'],
    support: ['airmail', 'flare'],
    unitCap: 56,
    lighting: 'afternoon',
  },
  start: {
    plastic: 600,
    power: 90,
    camera: at(52, 84),
    units: [
      { unit: 'worker', x: 54, y: 89, count: 5 },
      { unit: 'trooper', x: 49, y: 76, count: 8, tag: 'squad' },
      { unit: 'medic', x: 54, y: 76, tag: 'squad' },
      { unit: 'scout', x: 56, y: 76, tag: 'squad' },
      // The hill has its own guard, which stays on the hill.
      { unit: 'antSoldier', x: 49, y: 44, count: 7, guard: { radius: 8 } },
      { unit: 'antSpitter', x: 60, y: 43, count: 4, guard: { radius: 8 } },
      { unit: 'antMajor', x: 55, y: 46, count: 2, guard: { radius: 8 } },
      // Guards at the side doors.
      { unit: 'antGuard', x: 14, y: 40, guard: { radius: 3 }, facing: 0.8 },
      { unit: 'antSoldier', x: 17, y: 44, count: 4, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 16, y: 34, count: 2, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 93, y: 22, count: 7, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 90, y: 18, count: 3, guard: { radius: 7 } },
      { unit: 'antGuard', x: 96, y: 18, count: 2, guard: { radius: 3 }, facing: 1.6 },
      { unit: 'antGuard', x: 94, y: 71, guard: { radius: 3 }, facing: 3 },
      { unit: 'antSoldier', x: 95, y: 65, count: 4, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 98, y: 63, count: 2, guard: { radius: 7 } },
    ],
    buildings: [
      { building: 'hq', tx: 50, ty: 82, upgrades: ['annex'] },
      { building: 'barracks', tx: 43, ty: 82, upgrades: ['locker'] },
      { building: 'power', tx: 57, ty: 80 },
      { building: 'nest', tx: 54, ty: 32, tag: 'nest' },
      { building: 'burrow', tx: 9, ty: 36, tag: 'west-door' },
      { building: 'burrow', tx: 95, ty: 12, tag: 'north-door' },
      { building: 'burrow', tx: 96, ty: 70, tag: 'east-door' },
    ],
    nodes: [
      { node: 'toyTruck', x: 60, y: 86.5, amount: 2200 },
      { node: 'toyRobot', x: 46, y: 90, amount: 1700 },
      { node: 'batteryPack', x: 52, y: 93.5, amount: 300 },
      { node: 'toyCastle', x: 24, y: 64, amount: 1800 },
      { node: 'toyCastle', x: 80, y: 74, amount: 1800 },
      { node: 'crumbs', x: 26, y: 40, amount: 300 },
      { node: 'crumbs', x: 86, y: 50, amount: 300 },
      { node: 'crumbs', x: 70, y: 12, amount: 300 },
    ],
  },
  zones: [{ id: 'hill', label: 'The anthill', x: 56, y: 38, radius: 9 }],
  ants: {
    foragersPerNest: 3,
    garrison: { antSoldier: 2, antSpitter: 1 },
    waves: [
      { id: 'west', label: 'Attack from the fence', at: 150, warning: 25, from: at(16, 42), units: { antSoldier: 6, antSpitter: 1 }, via: [at(28, 70)], target: 'hq', requiresTag: 'west-door', repeat: { every: 140, growth: 1.15, times: 12 } },
      { id: 'east', label: 'Attack from the stone pile', at: 215, warning: 25, from: at(93, 73), units: { antSoldier: 7 }, via: [at(78, 79)], target: 'hq', requiresTag: 'east-door', repeat: { every: 140, growth: 1.15, times: 12 } },
      { id: 'north', label: 'Attack from the roots', at: 290, warning: 25, major: true, from: at(92, 18), units: { antSoldier: 6, antSpitter: 3 }, via: [at(99, 48), at(82, 79)], target: 'hq', requiresTag: 'north-door', repeat: { every: 170, growth: 1.15, times: 12 } },
      { id: 'revenge', label: 'The hill strikes back', warning: 30, major: true, from: at(56, 50), units: { antSoldier: 9, antSpitter: 3, antMajor: 1 }, target: 'hq' },
      { id: 'answer', label: 'The whole hill', warning: 40, major: true, from: at(56, 50), units: { antSoldier: 13, antSpitter: 5, antMajor: 2 }, target: 'hq' },
    ],
  },
  objectives: [
    { id: 'west', kind: 'destroy', tag: 'west-door', count: 1, text: 'Close the entrance by the fence', hint: 'Follow the trail west, then north along the fence.' },
    { id: 'east', kind: 'destroy', tag: 'east-door', count: 1, text: 'Close the entrance at the stone pile', hint: 'East along the trail, past the toy castle.' },
    { id: 'north', kind: 'destroy', tag: 'north-door', count: 1, text: 'Close the entrance under the roots', hint: 'Far in the north-east. The trail along the east side avoids the hill.' },
    { id: 'gearworks', kind: 'upgrade', upgrade: 'gearworks', count: 1, text: 'Fit a Workshop with the Gearworks', hint: 'Build a Workshop, select it and press U. It unlocks the Windup Helicopter and the Foam Mortar Cart.' },
    { id: 'look', kind: 'reach', zone: 'hill', unit: 'helicopter', count: 1, optional: true, text: 'Fly a Windup Helicopter over the anthill', after: ['gearworks'], hint: 'In quickly, out quickly. The Spitters up there can aim at the sky.' },
    { id: 'answer', kind: 'defeatWaves', waves: ['answer'], text: 'Beat back the counterattack from the hill', after: ['west', 'east', 'north'], hint: 'They come straight down the slope at the base. Get everyone home.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The Command Post was overrun. The anthill just became a two-storey property.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'There it is. Big, ugly and full. We are not going up there today. We are going to lock the side doors.' }] },
    { id: 'scouting', when: { kind: 'time', at: 14 }, do: [{ kind: 'message', speaker: 'scout', text: 'Trails lead west to the fence and east to the stones. The third one is somewhere far behind the hill. Naturally.' }] },
    { id: 'gears', when: { kind: 'objective', id: 'gearworks', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Gearworks are turning. The helicopter runs on a rubber band and optimism. The mortar runs on shaving foam. Both work, mostly.', tone: 'success' }] },
    { id: 'looked', when: { kind: 'objective', id: 'look', delay: 1 }, do: [{ kind: 'grant', plastic: 150, power: 40 }, { kind: 'reveal', x: 95, y: 15, radius: 9, seconds: 60 }, { kind: 'reveal', x: 12, y: 39, radius: 8, seconds: 60 }, { kind: 'message', speaker: 'scout', text: 'Wonderful view. I could follow the trails all the way to the west and north-east doors. Marking them now, and please land.', tone: 'success' }] },
    { id: 'west-closed', when: { kind: 'destroyed', tag: 'west-door' }, do: [{ kind: 'grant', plastic: 150 }, { kind: 'message', speaker: 'engineer', text: 'West entrance closed and stamped flat. No more visitors from the fence.', tone: 'success' }] },
    { id: 'east-closed', when: { kind: 'destroyed', tag: 'east-door' }, do: [{ kind: 'grant', plastic: 150 }, { kind: 'message', speaker: 'engineer', text: 'Stone pile entrance closed. I left a note.', tone: 'success' }] },
    {
      id: 'revenge',
      when: { kind: 'any', of: [
        { kind: 'all', of: [{ kind: 'destroyed', tag: 'west-door' }, { kind: 'destroyed', tag: 'east-door' }] },
        { kind: 'all', of: [{ kind: 'destroyed', tag: 'west-door' }, { kind: 'destroyed', tag: 'north-door' }] },
        { kind: 'all', of: [{ kind: 'destroyed', tag: 'east-door' }, { kind: 'destroyed', tag: 'north-door' }] },
      ] },
      do: [
        { kind: 'startWave', wave: 'revenge' },
        { kind: 'ping', x: 56, y: 50, tone: 'warning' },
        { kind: 'message', speaker: 'scout', text: 'Two down, and the hill is furious. A big pack is coming straight down the slope at the base.', tone: 'warning' },
      ],
    },
    {
      id: 'answer', when: { kind: 'all', of: [{ kind: 'objective', id: 'west' }, { kind: 'objective', id: 'east' }, { kind: 'objective', id: 'north' }] },
      do: [
        { kind: 'startWave', wave: 'answer' },
        { kind: 'ping', x: 56, y: 50, tone: 'warning' },
        { kind: 'message', speaker: 'command', text: 'All three doors shut. Now the whole hill wants a word with us, at our place, in under a minute. Everybody home!', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'guard', text: 'Sparks mean your shots bounce off a Nest Guard. Send a second squad around its side, or use Foam Mortar Carts.', when: { kind: 'time', at: 110 }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'target', text: 'Right-click an entrance to make the whole squad fire at it.', keys: ['Right Click'], when: { kind: 'time', at: 60 }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 780,
};
