import type { MissionDef, UnitSpawn } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/** A pile of ants asleep on the boards. */
const pile = (x: number, y: number, soldiers: number, workers = 0): UnitSpawn[] => [
  { unit: 'antSoldier', x, y, count: soldiers, asleep: true, tag: 'sleepers' },
  ...(workers ? [{ unit: 'antWorker' as const, x: x + 0.6, y: y + 0.6, count: workers, asleep: true, guard: { radius: 7 }, tag: 'sleepers' }] : []),
];

/**
 * The tool shed at night. Door in the south-west, workbench lamp in the
 * north-east, two shelves across the room and sleeping ants on every free
 * board. The way in is slow and quiet. The way out is not.
 */
export const mission16: MissionDef = {
  id: 16,
  title: 'Do Not Wake Them',
  focus: 'Stealth',
  briefing: {
    situation:
      'The gate held for one night. Then the knocking started, and not from the garden side: it comes from under the tool shed. Sergeant Sprue sent six of the crew in to look. That was four hours ago. The shed floor is covered with sleeping ants, and all of them are facing the same way.',
    orders: [
      'Find the three pairs of the missing crew.',
      'Switch on the lamp above the workbench, in the north-east corner.',
      'Get at least four of the crew back out through the door.',
    ],
    advice: [
      'Your soldiers let sleeping ants lie. They wake up from gunshots, and from boots right next to them. Walk around each pile, not through it.',
      'Use plain move orders. An attack-move that meets something awake turns into a noise.',
      'Water makes no sound. Two Sprayers go with you for whatever is still up and about.',
      'If a pile does wake, back into a gap between the shelves and let them come to you.',
    ],
  },
  debrief:
    'Everyone who is coming out is out. Sprue counted the crew twice, then nailed a plank across the door. The tapping has not stopped. It has moved.',
  map: {
    width: 100,
    height: 70,
    seed: 116,
    base: 'wood',
    backdrop: 'shed',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 6, y: 62, r: 6, rough: 2 },
      { surface: 'dirt', shape: 'circle', x: 57, y: 37, r: 6, rough: 2 },
      { surface: 'stone', shape: 'rect', x: 70, y: 1, w: 29, h: 14, rough: 0 },
      { surface: 'moss', shape: 'circle', x: 95, y: 64, r: 5, rough: 1.6 },
      { surface: 'sand', shape: 'circle', x: 20, y: 5, r: 5, rough: 1.8 },
    ],
    hills: [],
    hoses: [{ points: [at(100, 52), at(92, 54), at(90, 60), at(96, 70)], color: 'green' }],
    props: [
      // Two rows of shelving across the room.
      ...wall('shelf', 15, 48, 41, 48, 2.4, 13),
      ...wall('shelf', 52, 48, 78, 48, 2.4, 13),
      ...wall('shelf', 21, 25, 47, 25, 2.4, 13),
      ...wall('shelf', 58, 25, 82, 25, 2.4, 12),
      prop('crate', 94, 47, { w: 9, h: 5 }),
      prop('crate', 5, 26, { w: 7, h: 5, variant: 1 }),
      prop('crate', 47, 6, { w: 5, h: 8, variant: 2 }),
      prop('crate', 25, 37, { w: 5, h: 4, rot: 0.2, variant: 1 }),
      prop('workLamp', 86, 7),
      prop('paintCan', 62, 55, { variant: 0 }),
      prop('paintCan', 65.6, 57.4, { variant: 1 }),
      prop('paintCan', 93, 33, { variant: 2 }),
      prop('paintCan', 8, 10, { variant: 3 }),
      prop('paintCan', 5, 14, { variant: 0 }),
      prop('wateringCan', 47, 35, { rot: 0.5 }),
      prop('bucket', 68, 38, { variant: 1 }),
      prop('flowerpot', 96, 4, { variant: 1 }),
      prop('flowerpotSmall', 22, 64, { variant: 2 }),
      prop('flowerpotTipped', 46, 53.5, { rot: 0.1 }),
      prop('boot', 86, 57, { rot: -0.4 }),
      prop('rake', 30, 15.5, { rot: 0.06 }),
      prop('trowel', 70, 32, { rot: 1.1 }),
      ...props('brick', [[12, 40, 0.3], [52, 18, 0.1], [89, 20, 1.2], [6, 48, 0.1]]),
      ...props('toyBlock', [[44, 44, 0.4], [73, 18, 0.2], [17, 55, 0.5]]),
      ...props('acorn', [[34, 41], [64, 44], [91, 41], [42, 20], [9, 33]]),
      ...props('mushroom', [[96, 66], [93, 63], [97, 61]]),
      ...strew(['twig', 'leaf', 'bottleCap'], 161, 3, 3, 94, 64, 60),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'shed', visionScale: 0.6, eerie: true },
  start: {
    plastic: 0,
    power: 0,
    camera: at(12, 60),
    units: [
      { unit: 'trooper', x: 8, y: 61, count: 5, tag: 'squad' },
      { unit: 'sprayer', x: 10.5, y: 59, count: 2, tag: 'squad' },
      { unit: 'medic', x: 6, y: 64, tag: 'squad' },
      { unit: 'scout', x: 12, y: 62, tag: 'squad' },
      // Sprue's crew, in pairs, not moving a muscle.
      { unit: 'trooper', x: 68.6, y: 59.6, count: 2, stranded: true, tag: 'crew' },
      { unit: 'sprayer', x: 95, y: 36.5, count: 2, stranded: true, tag: 'crew' },
      { unit: 'lobber', x: 5, y: 17.4, count: 2, stranded: true, tag: 'crew' },
      // South aisle.
      ...pile(32, 53, 3, 2),
      ...pile(39, 65, 2, 1),
      ...pile(76, 52.4, 3, 2),
      ...pile(77, 66, 2, 2),
      // Middle of the room.
      ...pile(84, 41.5, 2, 2),
      ...pile(80, 29.5, 2, 2),
      ...pile(58, 38, 4, 6),
      ...pile(38, 31, 3, 2),
      ...pile(38, 44, 3, 1),
      ...pile(17, 43, 3, 2),
      ...pile(15, 31.5, 2, 1),
      // By the workbench.
      ...pile(24, 9, 3, 2),
      ...pile(36, 20.5, 2, 1),
      ...pile(56, 11, 4, 4),
      ...pile(68, 20.5, 3, 1),
      { unit: 'antMajor', x: 92, y: 19, asleep: true, tag: 'sleepers' },
      // Two that cannot sleep.
      { unit: 'antSoldier', x: 70, y: 43, patrol: [at(48, 41), at(70, 43)] },
      { unit: 'antSoldier', x: 52, y: 21, patrol: [at(40, 17), at(52, 21), at(62, 18)] },
    ],
    buildings: [],
    nodes: [],
  },
  zones: [
    { id: 'lamp', label: 'Workbench lamp', x: 83, y: 11.5, radius: 3.5 },
    { id: 'door', label: 'Shed door', x: 8, y: 61, radius: 6 },
  ],
  ants: {
    waves: [
      { id: 'boards-1', label: 'Under the floorboards', warning: 6, from: at(57, 33), units: { antSoldier: 6 }, target: 'squad' },
      { id: 'boards-2', label: 'Behind the shelves', warning: 18, major: true, from: at(95, 25), units: { antSoldier: 5, antMajor: 1 }, target: 'squad' },
      { id: 'boards-3', label: 'Out of the wall', warning: 12, from: at(3, 33), units: { antSoldier: 5 }, target: { tag: 'crew' } },
    ],
  },
  objectives: [
    { id: 'crew', kind: 'rescue', tag: 'crew', count: 6, text: 'Find the three pairs of the missing crew', hint: 'Somebody is blinking a torch at each spot. Walk right up to them.', markers: [at(67, 61), at(94, 37), at(6, 18)] },
    { id: 'lamp', kind: 'reach', zone: 'lamp', count: 1, text: 'Switch on the lamp above the workbench', hint: 'The chain hangs in the north-east corner. Have the whole crew with you before you pull it.', after: ['crew'] },
    { id: 'out', kind: 'reach', zone: 'door', tag: 'crew', count: 4, text: 'Bring four of the crew back to the door', hint: 'Do not stop to fight in the open. Tanks are coming in along the south aisle.', after: ['lamp'] },
    { id: 'quiet', kind: 'quiet', tag: 'sleepers', until: 'lamp', optional: true, text: 'Wake nobody before the lamp is on', hint: 'No shots near a pile, and no boots within two steps of one.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'crew', minAlive: 4, reason: 'Too many of the crew stayed in the shed.' },
    { kind: 'noUnits', reason: 'Nobody came out of the shed. The door closed by itself.' },
    { kind: 'timeout', seconds: 840, reason: 'By morning the torches in the shed had all gone out.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'My crew is in there. Three torches, look: one down this aisle, one behind the second shelf, one in the far corner. And keep your voices down.' }, { kind: 'reveal', x: 67, y: 60, radius: 4, seconds: 14 }, { kind: 'ping', x: 67, y: 60 }] },
    { id: 'tap-1', when: { kind: 'time', at: 26 }, do: [{ kind: 'message', speaker: 'unknown', text: 'tap. tap tap. tap.' }] },
    { id: 'facing', when: { kind: 'time', at: 34 }, do: [{ kind: 'message', speaker: 'scout', text: 'You see it too, right? Every single one is facing the middle of the floor. Like they are listening.' }] },
    { id: 'woke', when: { kind: 'objectiveFailed', id: 'quiet' }, do: [{ kind: 'message', speaker: 'scout', text: 'They are up! Back to the shelves, one gap, everybody shoot the same way!', tone: 'warning' }] },
    { id: 'found', when: { kind: 'rescued', tag: 'crew' }, do: [{ kind: 'message', speaker: 'field', text: 'Whisper, please. We came for a fuse and then they lay down all around us. All at once, as if somebody had told them to.', tone: 'success' }] },
    { id: 'tap-2', when: { kind: 'time', at: 150 }, do: [{ kind: 'message', speaker: 'unknown', text: 'tap tap. tap tap. tap tap.' }] },
    { id: 'all', when: { kind: 'objective', id: 'crew', delay: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'That is all six. The door has jammed and I cannot see the latch. Get me light: the lamp above the workbench, pull the chain. Then come straight back.' }, { kind: 'reveal', x: 83, y: 11, radius: 5, seconds: 14 }, { kind: 'ping', x: 83, y: 11 }] },
    {
      id: 'lights', when: { kind: 'objective', id: 'lamp', delay: 0 },
      do: [
        { kind: 'ambient', lighting: 'lamplight', seconds: 0.4, vision: 1 },
        { kind: 'reveal', x: 50, y: 35, radius: 70, seconds: 7 },
        { kind: 'message', speaker: 'unknown', text: '(the tapping stops)' },
      ],
    },
    {
      id: 'rise', when: { kind: 'objective', id: 'lamp', delay: 2.5 },
      do: [
        { kind: 'wake', tag: 'sleepers', hunt: true },
        { kind: 'startWave', wave: 'boards-1' },
        { kind: 'startWave', wave: 'boards-2' },
        { kind: 'message', speaker: 'command', text: 'Oh, that is a lot of them. RUN. Back to the door! The latch is free and two tanks are coming in along the south aisle.', tone: 'warning' },
        { kind: 'spawnUnits', units: [{ unit: 'tank', x: 7, y: 58.5, faction: 'ally', convoy: { path: [at(22, 59), at(46, 60), at(79, 60)], escortRadius: 0, haltRadius: 0 } }, { unit: 'tank', x: 7, y: 63, faction: 'ally', convoy: { path: [at(24, 60), at(46, 60), at(72, 61)], escortRadius: 0, haltRadius: 0 } }, { unit: 'halftrack', x: 11, y: 61, faction: 'ally', convoy: { path: [at(24, 60), at(46, 60), at(82, 56)], escortRadius: 0, haltRadius: 0 } }] },
      ],
    },
    { id: 'wall', when: { kind: 'objective', id: 'lamp', delay: 24 }, do: [{ kind: 'startWave', wave: 'boards-3' }] },
  ],
  tips: [
    { id: 'around', when: { kind: 'time', at: 12 }, until: { kind: 'seconds', seconds: 9 }, text: 'Right-click to walk. Queue several points with Shift + right-click to lead the squad around a pile.' },
  ],
  parTime: 480,
};
