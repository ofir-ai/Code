import type { MissionDef } from '../../shared/mission';
import type { PatchDef } from '../../shared/terrain';
import { at, prop, props, strew } from './kit';

/** Overlapping round slabs across the pond: the northern crossing. */
const slabs: PatchDef[] = [at(34, 21), at(37.5, 19.5), at(41, 20.5), at(44.5, 19), at(48, 20), at(51.5, 19)].map((p) => ({
  surface: 'stone', shape: 'circle', x: p.x, y: p.y, r: 2.9, rough: 0.3,
}));

/**
 * Garden pond. Home bank in the west with little plastic, a collapsed toy
 * castle on the far bank. Stepping stones cross in the north, a plank in the south.
 */
export const mission03: MissionDef = {
  id: 3,
  title: 'Stepping Stones',
  focus: 'Expansion',
  briefing: {
    situation:
      'Our bank of the pond is nearly stripped. Across the water lies a whole toy castle, collapsed and free for the taking, apart from the ants who are already taking it.',
    orders: [
      'Clear the ants off the far bank.',
      'Build a Depot beside the toy castle.',
      'Deliver 1200 plastic to the far bank and keep the Haulers alive while they do it.',
    ],
    advice: [
      'There are two ways over: stepping stones in the north, a plank in the south.',
      'The colony raids whatever stands alone. A Cap Gun Nest beside the new Depot saves a lot of glue.',
      'New in the crate: the Lookout Tower. It sees further than anything else we can build and takes shots at whatever it sees.',
    ],
  },
  debrief:
    'The castle is coming home one tower at a time. The Haulers have asked for a boat. The Haulers have been told to use the stones.',
  map: {
    width: 90,
    height: 74,
    seed: 33,
    base: 'lawn',
    backdrop: 'hedge',
    patches: [
      { surface: 'moss', shape: 'path', points: [at(46, 0), at(41, 16), at(45, 34), at(40, 52), at(44, 74)], width: 21, rough: 1.6 },
      { surface: 'water', shape: 'path', points: [at(46, -4), at(42, 16), at(45, 34), at(40, 52), at(44, 78)], width: 15, rough: 1.4 },
      ...slabs,
      { surface: 'wood', shape: 'rect', x: 31, y: 51, w: 21, h: 5, rough: 0 },
      { surface: 'dirt', shape: 'circle', x: 14, y: 36, r: 11, rough: 1.5 },
      { surface: 'dirt', shape: 'path', points: [at(18, 32), at(26, 24), at(34, 21)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(18, 42), at(24, 51), at(32, 53.5)], width: 3 },
      { surface: 'sand', shape: 'circle', x: 66, y: 38, r: 9, rough: 1.4 },
      { surface: 'dirt', shape: 'path', points: [at(51, 19), at(59, 26), at(66, 36), at(58, 48), at(50, 53)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(68, 32), at(76, 22), at(81, 13)], width: 3 },
      { surface: 'tallgrass', shape: 'circle', x: 79, y: 58, r: 7, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 62, y: 10, r: 5, rough: 1.5 },
      { surface: 'mud', shape: 'circle', x: 55, y: 66, r: 4.5, rough: 1.2 },
    ],
    hills: [
      { x: 42, y: 40, r: 14, height: -0.5 },
      { x: 13, y: 12, r: 10, height: 1.2 },
      { x: 80, y: 13, r: 10, height: 1.3 },
      { x: 78, y: 42, r: 8, height: 0.8 },
    ],
    hoses: [],
    props: [
      prop('gnome', 14, 16, { variant: 0 }),
      prop('rock', 27, 13), prop('rock', 30, 45, { variant: 1 }), prop('rock', 56, 15, { variant: 2 }), prop('rock', 56, 58),
      prop('rock', 76, 32, { variant: 1 }), prop('stump', 26, 65), prop('log', 70, 50, { rot: 0.3, w: 8 }),
      prop('toyBlock', 60, 33, { rot: 0.3, variant: 0 }), prop('toyBlock', 71, 44, { rot: -0.5, variant: 2 }), prop('blockTower', 72, 30, { rot: 0.1, variant: 1 }),
      ...props('pebble', [[33, 27], [33, 38], [53, 28], [54, 43], [30, 62], [51, 60]]),
      ...props('mushroom', [[8, 60], [11, 63], [84, 48]]),
      ...props('pinecone', [[7, 25], [84, 27]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 31, 2, 2, 27, 70, 34),
      ...strew(['clover', 'grassTuft', 'leaf', 'petal'], 32, 56, 2, 32, 70, 34),
    ],
  },
  rules: { buildings: ['depot', 'barracks', 'gunnest', 'tower'], units: ['worker', 'trooper', 'scout'], unitCap: 36, lighting: 'morning' },
  start: {
    plastic: 260,
    power: 0,
    camera: at(16, 36),
    units: [
      { unit: 'worker', x: 16, y: 39, count: 3 },
      { unit: 'trooper', x: 20, y: 32, count: 5, tag: 'squad' },
      { unit: 'antSoldier', x: 64, y: 32, count: 5, tag: 'bank-guard', guard: { radius: 9 } },
    ],
    buildings: [
      { building: 'hq', tx: 9, ty: 33 },
      { building: 'burrow', tx: 80, ty: 9, tag: 'burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 20, y: 38, amount: 650 },
      { node: 'toyRobot', x: 10, y: 44, amount: 350 },
      { node: 'toyCastle', x: 67, y: 38, amount: 3200 },
      { node: 'crumbs', x: 72, y: 17, amount: 300 },
      { node: 'crumbs', x: 77, y: 26, amount: 220 },
    ],
  },
  zones: [{ id: 'far-bank', label: 'Far bank', x: 65, y: 39, radius: 9 }],
  ants: {
    foragersPerNest: 3,
    scoutInterval: 75,
    scoutRoutes: [
      [at(80, 15), at(66, 28), at(51, 19), at(34, 21), at(24, 30)],
      [at(80, 15), at(68, 46), at(52, 53), at(31, 53)],
    ],
    garrison: { antSoldier: 2 },
    raids: { firstAt: 200, interval: 85, size: 3, growth: 0.5, maxSize: 7, mix: ['antSoldier', 'antSoldier', 'antSpitter'] },
    waves: [
      { id: 'counter', label: 'Counterattack', warning: 28, major: true, from: at(82, 15), units: { antSoldier: 7, antSpitter: 2 }, via: [at(74, 26)], target: at(65, 43) },
    ],
  },
  objectives: [
    { id: 'clear', kind: 'destroy', tag: 'bank-guard', count: 5, text: 'Clear the ants off the far bank', hint: 'Cross with the whole squad. Press F and click the far side to fight your way over.', markers: [at(65, 34)] },
    { id: 'depot', kind: 'build', building: 'depot', count: 1, zone: 'far-bank', text: 'Build a Depot on the far bank', after: ['clear'], hint: 'Bring two Haulers over and place it right beside the castle.' },
    { id: 'collect', kind: 'collect', resource: 'plastic', amount: 1200, zone: 'far-bank', text: 'Deliver 1200 plastic to the far bank', after: ['depot'], hint: 'More Haulers finish sooner. Guard them: raids go for whoever works alone.' },
    { id: 'burrow', kind: 'destroy', tag: 'burrow', count: 1, optional: true, text: 'Close the nest entrance in the north-east', after: ['depot'], hint: 'No entrance, no raids. Bring at least eight Troopers.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The home bank was overrun while the squad was away. No Command Post, no supply line.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'I count about a thousand plastic left on this side. Over there? One entire castle. Do the maths, or let me do it: we are crossing.' }] },
    { id: 'spot', when: { kind: 'zoneEntered', zone: 'far-bank' }, do: [{ kind: 'message', speaker: 'scout', text: 'Five Biters around the castle. They have not posted a lookout. Rude, but helpful.' }] },
    { id: 'clear-done', when: { kind: 'objective', id: 'clear', delay: 1 }, do: [{ kind: 'message', speaker: 'command', text: 'Far bank is clear. Get a Depot up before they send someone to complain.' }] },
    {
      id: 'depot-done', when: { kind: 'objective', id: 'depot', delay: 2 },
      do: [
        { kind: 'reveal', x: 80, y: 13, radius: 7, seconds: 30 },
        { kind: 'message', speaker: 'scout', text: 'Found their door, north-east on the rise. That is where the raids come from. Close it if you have soldiers to spare, or put up a Lookout Tower and see them coming.' },
      ],
    },
    {
      id: 'counter', when: { kind: 'any', of: [{ kind: 'objective', id: 'depot', delay: 60 }, { kind: 'time', at: 600 }] },
      do: [
        { kind: 'startWave', wave: 'counter' },
        { kind: 'ping', x: 74, y: 26, tone: 'warning' },
        { kind: 'message', speaker: 'field', text: 'A real counterattack is forming at their door. Pull the Haulers back behind the squad and brace.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'nest', text: 'A Cap Gun Nest needs a Barracks first. Press B, then G, and place it between the Depot and the ants.', keys: ['B', 'G'], when: { kind: 'objective', id: 'depot' }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'tower', text: 'A Lookout Tower (press B, then T) spots raids long before they arrive. Place it between the castle and the north-east corner.', keys: ['B', 'T'], when: { kind: 'objective', id: 'depot', delay: 25 }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'idle', text: 'Press Tab to find Haulers with nothing to do.', keys: ['Tab'], when: { kind: 'time', at: 90 }, until: { kind: 'seconds', seconds: 12 } },
    { id: 'queue', text: 'Hold Shift while right-clicking to queue orders, for example a safe path over the southern plank.', keys: ['Shift', 'Right Click'], when: { kind: 'time', at: 25 }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 540,
};
