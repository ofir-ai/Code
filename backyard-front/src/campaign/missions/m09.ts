import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * The compost corner. The base stands on a dry island of mulch in the middle;
 * three rich but exposed sites lie north, west and east, each with its own
 * neighbours.
 */
export const mission09: MissionDef = {
  id: 9,
  title: 'Compost Corner',
  focus: 'Territory',
  briefing: {
    situation:
      'The compost heap is warm, smelly and full of everything we need. Three supply sites lie around our camp, and every ant in the garden considers this place a restaurant. One small colony in the south, amber-coloured and polite, only wants its crumbs.',
    orders: [
      'Take the Eggshell Pit, the Coffee Grounds and the Apple Core.',
      'Keep all three under control at the same time for four minutes in total.',
    ],
    advice: [
      'A site is yours while your soldiers hold it. The clock runs only while you hold all three.',
      'The attacks come from different corners. Cap Gun Nests can hold a site while the squad is elsewhere.',
      'The Amber Colony has no quarrel with us. Keep its Foragers alive while they fill their pantry, and they may return the favour.',
      'Sprayers need power and a Specialist Locker, and are worth it. One of them clears a whole pack of Biters at arm’s length.',
    ],
  },
  debrief:
    'Three sites, four minutes, one very long shower. Sergeant Sprue has declared coffee grounds a building material. Nobody has the energy to object.',
  map: {
    width: 102,
    height: 90,
    seed: 99,
    base: 'mulch',
    backdrop: 'garden',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 50, y: 50, r: 13, rough: 2 },
      { surface: 'moss', shape: 'circle', x: 48, y: 15, r: 10, rough: 1.8 },
      { surface: 'mud', shape: 'circle', x: 15, y: 60, r: 5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 17, y: 56, r: 9, rough: 1.6 },
      { surface: 'dirt', shape: 'circle', x: 85, y: 58, r: 9.5, rough: 1.6 },
      { surface: 'dirt', shape: 'path', points: [at(50, 40), at(46, 30), at(48, 20)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(40, 52), at(30, 54), at(20, 56)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(60, 51), at(72, 56), at(82, 58)], width: 4 },
      { surface: 'mud', shape: 'path', points: [at(28, 26), at(34, 36), at(30, 44)], width: 5, rough: 1.4 },
      { surface: 'mud', shape: 'path', points: [at(72, 30), at(68, 40), at(74, 47)], width: 5, rough: 1.4 },
      { surface: 'tallgrass', shape: 'circle', x: 50, y: 82, r: 6, rough: 2 },
      { surface: 'lawn', shape: 'rect', x: 0, y: 80, w: 102, h: 10, rough: 1.6 },
    ],
    hills: [
      { x: 50, y: 50, r: 15, height: 0.8, plateau: 0.6 },
      { x: 48, y: 14, r: 12, height: -0.6, plateau: 0.5 },
      { x: 17, y: 56, r: 10, height: 0.6 },
      { x: 86, y: 58, r: 11, height: 1.1 },
      { x: 20, y: 14, r: 12, height: 1.6 },
      { x: 84, y: 14, r: 12, height: 1.6 },
    ],
    hoses: [],
    props: [
      // Rotting boards that keep the three roads apart.
      ...wall('log', 20, 30, 38, 40, 1.4, 11),
      ...wall('log', 62, 40, 82, 32, 1.4, 11),
      ...wall('log', 30, 68, 44, 74, 1.4, 8),
      ...props('eggshell', [[42, 10], [55, 11], [40, 19], [57, 20], [52, 7]], 1.2),
      ...props('appleCore', [[92, 52], [79, 66], [92, 64]], 1.3),
      ...props('orangePeel', [[10, 49], [24, 48], [34, 60], [66, 62], [60, 26]]),
      prop('trowel', 74, 74, { rot: 0.3 }),
      prop('rake', 26, 80, { rot: 0.05 }),
      ...props('mushroom', [[8, 64], [11, 66], [36, 24], [64, 32], [95, 40]]),
      ...props('rock', [[62, 14], [33, 14], [6, 34], [96, 32], [58, 72]]),
      ...props('pebble', [[44, 32], [54, 33], [27, 58], [70, 52], [44, 64], [60, 62]]),
      ...strew(['leaf', 'twig', 'petal'], 91, 2, 2, 98, 76, 80),
      ...strew(['grassTuft', 'clover', 'daisy'], 92, 2, 80, 98, 8, 22),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'barricade', 'gunnest', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'scrapHauler', 'dozer'],
    upgrades: ['annex', 'locker'],
    unitCap: 50,
    lighting: 'overcast',
  },
  start: {
    plastic: 560,
    power: 20,
    camera: at(50, 50),
    units: [
      { unit: 'worker', x: 51, y: 56, count: 4 },
      { unit: 'trooper', x: 48, y: 42, count: 7, tag: 'squad' },
      { unit: 'medic', x: 53, y: 42, tag: 'squad' },
      { unit: 'antSoldier', x: 47, y: 13, count: 5, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 15, y: 55, count: 4, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 86, y: 62, count: 5, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 88, y: 55, guard: { radius: 7 } },
      // The neighbours.
      { unit: 'antWorker', x: 60, y: 82, count: 6, faction: 'neutral', vulnerable: true, tag: 'amber' },
    ],
    buildings: [
      { building: 'hq', tx: 48, ty: 48 },
      { building: 'barracks', tx: 42, ty: 45 },
      { building: 'burrow', tx: 17, ty: 9, tag: 'burrow-west' },
      { building: 'burrow', tx: 84, ty: 9, tag: 'burrow-east' },
      { building: 'burrow', tx: 56, ty: 77, faction: 'neutral', tag: 'amber-nest' },
    ],
    nodes: [
      { node: 'toyTruck', x: 57, y: 55, amount: 1500 },
      { node: 'toyRobot', x: 45, y: 57, amount: 1300 },
      { node: 'toyCastle', x: 48.5, y: 16, amount: 1600 },
      { node: 'toyTruck', x: 18, y: 58, amount: 1000 },
      { node: 'batteryPack', x: 84, y: 61, amount: 400 },
      { node: 'toyRobot', x: 89, y: 60, amount: 800 },
      { node: 'crumbs', x: 27, y: 19, amount: 300 },
      { node: 'crumbs', x: 76, y: 20, amount: 300 },
      { node: 'crumbs', x: 63, y: 7, amount: 200 },
      { node: 'crumbs', x: 67, y: 80, amount: 1600 },
    ],
  },
  zones: [
    { id: 'eggshell', label: 'Eggshell Pit', x: 48, y: 15, radius: 6.5, capturable: true, captureTime: 8, owner: 'ants' },
    { id: 'coffee', label: 'Coffee Grounds', x: 17, y: 56, radius: 6.5, capturable: true, captureTime: 8, owner: 'ants' },
    { id: 'amber', label: 'Amber Colony', x: 62, y: 79, radius: 7 },
    { id: 'apple', label: 'Apple Core', x: 86, y: 58, radius: 6.5, capturable: true, captureTime: 8, owner: 'ants' },
  ],
  ants: {
    foragersPerNest: 3,
    garrison: { antSoldier: 2, antSpitter: 1 },
    scoutInterval: 100,
    scoutRoutes: [[at(20, 14), at(16, 36), at(18, 54)], [at(85, 14), at(88, 36), at(85, 56)]],
    raids: { firstAt: 190, interval: 80, size: 3, growth: 0.5, maxSize: 7, mix: ['antSoldier', 'antSoldier', 'antSpitter'] },
    waves: [
      { id: 'thieves', label: 'Crumb thieves', at: 115, warning: 25, from: at(98, 84), units: { antSoldier: 3 }, target: { tag: 'amber' } },
      { id: 'thieves-2', label: 'More crumb thieves', at: 178, warning: 25, from: at(98, 84), units: { antSoldier: 4, antSpitter: 1 }, target: { tag: 'amber' } },
      { id: 'north', label: 'Pack from the north-east', at: 230, warning: 25, from: at(84, 16), units: { antSoldier: 6, antSpitter: 1 }, via: [at(66, 12)], target: at(50, 11) },
      { id: 'south-east', label: 'Pack from the lawn', at: 300, warning: 25, major: true, from: at(98, 84), units: { antSoldier: 7, antSpitter: 2 }, target: at(86, 55) },
      { id: 'south-west', label: 'Pack from the lawn', at: 370, warning: 25, major: true, from: at(4, 84), units: { antSoldier: 8, antSpitter: 2 }, target: at(17, 53), repeat: { every: 120, growth: 1.1, times: 6 } },
    ],
  },
  objectives: [
    { id: 'take', kind: 'capture', zones: ['eggshell', 'coffee', 'apple'], text: 'Take control of all three sites', hint: 'Clear the ants, then keep soldiers inside the circle until it turns green.' },
    { id: 'hold', kind: 'hold', zones: ['eggshell', 'coffee', 'apple'], seconds: 240, text: 'Hold all three sites for four minutes', hint: 'Split the army, or let Cap Gun Nests do the waiting.' },
    { id: 'amber', kind: 'protect', tag: 'amber', food: 700, minAlive: 3, optional: true, text: 'Protect the Amber Colony while it gathers crumbs', hint: 'Post a few soldiers by their crumbs in the south. At least three Foragers must live.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The camp was overrun. Everything ends up as compost eventually, but this was early.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Smell that? That is opportunity. Mostly banana, but also opportunity.' }] },
    { id: 'amber', when: { kind: 'time', at: 45 }, do: [{ kind: 'reveal', x: 62, y: 79, radius: 9, seconds: 30 }, { kind: 'ping', x: 62, y: 79 }, { kind: 'message', speaker: 'scout', text: 'Orange ants in the south, collecting crumbs. One of them waved. The brown ones will be along to rob them. Your call, but I like the ones that wave.' }] },
    {
      id: 'amber-help', when: { kind: 'objective', id: 'amber', delay: 2 },
      do: [
        {
          kind: 'spawnUnits',
          units: [
            { unit: 'antSoldier', x: 60, y: 82, count: 7, faction: 'ally', tag: 'amber-guard', patrol: [at(81, 63), at(84, 53)], leaveAfter: 220 },
            { unit: 'antMajor', x: 62, y: 83, faction: 'ally', tag: 'amber-guard', patrol: [at(82, 62), at(84, 54)], leaveAfter: 220 },
          ],
        },
        { kind: 'ping', x: 60, y: 82 },
        { kind: 'message', speaker: 'scout', text: 'Their pantry is full and they have not forgotten who stood guard. A squad of amber Biters and a Crusher is marching to the Apple Core, on our side. For a while.', tone: 'success' },
      ],
    },
    { id: 'amber-lost', when: { kind: 'objectiveFailed', id: 'amber' }, do: [{ kind: 'message', speaker: 'scout', text: 'The amber ants are shutting their door. Nobody waved this time.', tone: 'warning' }] },
    { id: 'first-site', when: { kind: 'any', of: [{ kind: 'zoneOwner', zone: 'eggshell', owner: 'player' }, { kind: 'zoneOwner', zone: 'coffee', owner: 'player' }, { kind: 'zoneOwner', zone: 'apple', owner: 'player' }] }, do: [{ kind: 'message', speaker: 'command', text: 'One site secured. Leave a guard and take the next. A site without soldiers is a gift.' }] },
    { id: 'all-sites', when: { kind: 'objective', id: 'take', delay: 1 }, do: [{ kind: 'grant', plastic: 150 }, { kind: 'message', speaker: 'command', text: 'All three are ours. Now keep them. I am starting my watch, and I will stop it whenever you lose one.', tone: 'success' }] },
    { id: 'south', when: { kind: 'time', at: 278 }, do: [{ kind: 'message', speaker: 'scout', text: 'New direction: a pack on the lawn, south-east. They are going for the Apple Core.', tone: 'warning' }] },
    { id: 'south-west', when: { kind: 'time', at: 348 }, do: [{ kind: 'message', speaker: 'scout', text: 'And now the south-west corner. They have worked out where our coffee is.', tone: 'warning' }] },
  ],
  tips: [
    { id: 'sprayer', text: 'Build a Battery Station and fit the Barracks with a Specialist Locker (U). Then train Sprayers with F.', keys: ['U', 'F'], when: { kind: 'time', at: 40 }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 660,
};
