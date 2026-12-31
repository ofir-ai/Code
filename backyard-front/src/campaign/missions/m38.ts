import type { MissionDef, UnitSpawn } from '../../shared/mission';
import { anthill, at, prop, props, strew, wall } from './kit';

/** A row of soldiers in their sleeping bags. */
const bunk = (x: number, y: number, count: number, unit: UnitSpawn['unit'] = 'trooper'): UnitSpawn =>
  ({ unit, x, y, count, faction: 'tan', guard: { radius: 9 }, asleep: true, tag: 'sleepers' });
/** Somebody has to stay up. */
const watch = (count: number, ...round: [number, number][]): UnitSpawn =>
  ({ unit: 'trooper', x: round[0][0], y: round[0][1], count, faction: 'tan', patrol: round.slice(1).map(([x, y]) => ({ x, y })) });

const HILL = anthill(4, 5, [[20, 9], [8, 24]], 5);

/**
 * The garage at three in the morning. The Tan army is asleep between its
 * tanks. The tanks are what we came for.
 */
export const mission38: MissionDef = {
  id: 38,
  title: 'Lights Out',
  focus: 'Stealth',
  briefing: {
    situation:
      'Three in the morning, under the garage door. Forty tan soldiers lie on the concrete in rows, and every one of them is breathing out at the same time. Three brand-new tanks stand between them, wound up to the last turn. Corporal Dash would like to borrow them.',
    orders: [
      'Reach the three parked tanks without waking the camp.',
      'Take a look at the plans on the Colonel\'s rug, between the rows.',
      'Drive at least two of them back to the garage door.',
    ],
    advice: [
      'Your soldiers let sleepers lie. Gunshots wake them, and so do boots right next to them.',
      'Sprayers make no sound. Send them ahead when a sentry stands in the way.',
      'Tanks are loud. They wake whoever is within four steps, so take the wide way around the rows.',
      'Use plain move orders. An attack-move that meets a sentry turns into a noise.',
    ],
  },
  debrief:
    'Three tanks went out under the door in first gear with a sock over each engine. In the morning Colonel Umber found three dry rectangles on the floor and one card: "Thank you for the parts." He has not slept since.',
  map: {
    width: 104,
    height: 72,
    seed: 138,
    base: 'stone',
    backdrop: 'shed',
    patches: [
      { surface: 'rug', shape: 'rect', x: 26, y: 26, w: 16, h: 9, rough: 0 },
      { surface: 'rug', shape: 'rect', x: 52, y: 40, w: 17, h: 9, rough: 0 },
      { surface: 'rug', shape: 'rect', x: 54, y: 12, w: 16, h: 8, rough: 0 },
      { surface: 'rug', shape: 'rect', x: 84, y: 40, w: 13, h: 9, rough: 0 },
      { surface: 'carpet', shape: 'rect', x: 54, y: 32, w: 8, h: 6, rough: 0 },
      { surface: 'mud', shape: 'circle', x: 44, y: 58, r: 5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 6, y: 64, r: 7, rough: 2 },
      { surface: 'wood', shape: 'rect', x: 76, y: 1, w: 27, h: 12, rough: 0 },
    ],
    hills: [],
    hoses: [{ points: [at(104, 64), at(98, 63), at(92, 66), at(84, 65), at(78, 72)], color: 'yellow' }],
    props: [
      ...wall('shelf', 14, 44, 36, 44, 2.4, 11),
      ...wall('shelf', 46, 27, 72, 27, 2.4, 13),
      ...wall('shelf', 78, 34, 100, 34, 2.4, 11),
      prop('crate', 30, 12, { w: 6, h: 9 }), prop('crate', 48, 5, { w: 8, h: 5, variant: 1 }), prop('crate', 100, 54, { w: 5, h: 8, variant: 2 }),
      prop('workLamp', 90, 4),
      prop('paintCan', 38, 52, { variant: 0 }), prop('paintCan', 41, 50, { variant: 2 }), prop('paintCan', 76, 20, { variant: 1 }), prop('paintCan', 12, 30, { variant: 3 }), prop('paintCan', 74, 58, { variant: 1 }),
      prop('bucket', 66, 64, { variant: 1 }),
      prop('boot', 24, 60, { rot: 0.2 }),
      prop('wateringCan', 90, 24, { rot: 0.7 }),
      prop('stump', 14, 20),
      ...props('brick', [[46, 44, 0.3], [20, 34, 1.1], [84, 18, 0.2], [56, 56, 0.8]]),
      ...props('toyBlock', [[44, 16, 0.4], [72, 50, 0.2], [26, 50, 0.6]]),
      ...props('pebble', [[10, 40], [34, 38], [66, 22], [88, 60], [50, 66]]),
      ...strew(['twig', 'leaf', 'bottleCap'], 381, 3, 3, 98, 66, 70),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 30, lighting: 'shed', visionScale: 0.65, eerie: true },
  start: {
    plastic: 0,
    power: 0,
    camera: at(12, 62),
    units: [
      { unit: 'dash', x: 10, y: 61, tag: 'squad' },
      { unit: 'sprayer', x: 12, y: 63, count: 5, tag: 'squad' },
      { unit: 'trooper', x: 8, y: 63, count: 2, tag: 'squad' },
      { unit: 'medic', x: 7, y: 61, tag: 'squad' },
      // Three tanks, ready to go.
      { unit: 'tank', x: 99, y: 12, stranded: true, tag: 'keys', facing: 1.6 },
      { unit: 'tank', x: 88, y: 57, stranded: true, tag: 'keys', facing: 3.1 },
      { unit: 'tank', x: 38, y: 6, stranded: true, tag: 'keys', facing: 1.6 },
      // The dormitory.
      bunk(29, 29, 4), bunk(35, 31, 4), bunk(39, 29, 3),
      bunk(55, 43, 4), bunk(60, 46, 4), bunk(66, 43, 4, 'gunner'),
      bunk(57, 15, 4), bunk(64, 17, 4),
      bunk(88, 43, 4), bunk(93, 46, 3, 'rocketeer'),
      bunk(82, 5, 3, 'gunner'),
      // Four who drew the short straw.
      watch(1, [22, 50], [44, 48], [40, 38], [22, 38]),
      watch(1, [72, 38], [74, 30], [50, 34], [48, 38]),
      watch(1, [78, 24], [94, 28], [80, 16]),
      watch(1, [52, 57], [66, 60], [70, 54], [50, 54]),
      ...HILL.units,
    ],
    buildings: [...HILL.buildings],
    nodes: [...HILL.nodes],
  },
  zones: [
    { id: 'plans', label: 'The Colonel\'s plans', x: 58, y: 35, radius: 3 },
    { id: 'door', label: 'Garage door', x: 9, y: 62, radius: 7 },
  ],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'tanks', kind: 'rescue', tag: 'keys', count: 3, text: 'Take the three parked tanks', hint: 'Walk right up to one and somebody climbs in. Start with the one at the north wall.', markers: [at(38, 6), at(99, 12), at(88, 57)] },
    { id: 'plans', kind: 'reach', zone: 'plans', unit: 'combat', count: 1, text: 'Read the Colonel\'s plans', hint: 'On the small rug in the middle, with sleepers to the south of it. One soldier is enough.' },
    { id: 'out', kind: 'reach', zone: 'door', tag: 'keys', count: 2, text: 'Drive two tanks out under the garage door', after: ['tanks', 'plans'], hint: 'South-west corner. That ticking noise is an alarm clock.' },
    { id: 'quiet', kind: 'quiet', tag: 'sleepers', until: 'tanks', optional: true, text: 'Wake nobody before you have all three', hint: 'No shots near the rugs, no boots within two steps, and tanks stay four steps away.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'keys', minAlive: 2, reason: 'Two of the tanks will not be going anywhere again.' },
    { kind: 'noUnits', reason: 'The garage is quiet again. None of ours is in it.' },
    { kind: 'timeout', seconds: 840, reason: 'The sun came in under the door, and forty tan soldiers sat up at once.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'scout', text: 'Whisper from here on. Rows of them, on the rugs, all asleep. Four sentries with a torch. Three lovely tanks.' }] },
    { id: 'breath', when: { kind: 'time', at: 24 }, do: [{ kind: 'message', speaker: 'unknown', text: '(somewhere in the dark, forty people breathe in)' }] },
    { id: 'breath-2', when: { kind: 'time', at: 38 }, do: [{ kind: 'message', speaker: 'unknown', text: '(and out)' }] },
    { id: 'dream', when: { kind: 'time', at: 95 }, do: [{ kind: 'message', speaker: 'rival', text: 'mmh... Resin... give back... the lid...' }] },
    { id: 'first', when: { kind: 'rescued', tag: 'keys' }, do: [{ kind: 'message', speaker: 'engineer', text: 'It purrs. Keep it off the rugs, first gear only. If one of them turns over, everybody stands still and thinks of England.', tone: 'success' }] },
    { id: 'woke', when: { kind: 'objectiveFailed', id: 'quiet' }, do: [{ kind: 'message', speaker: 'scout', text: 'They are up! So much for whispering. Get between the shelves and make every shot count!', tone: 'warning' }] },
    { id: 'read', when: { kind: 'objective', id: 'plans', delay: 1 }, do: [{ kind: 'message', speaker: 'scout', text: 'A map of the garden, all of it painted tan. An arrow goes through the pool, and one goes over our sandcastle. At the bottom it says: be home for supper.' }] },
    { id: 'tick', when: { kind: 'all', of: [{ kind: 'objective', id: 'tanks', delay: 3 }, { kind: 'objective', id: 'plans', delay: 3 }] }, do: [{ kind: 'message', speaker: 'unknown', text: 'tick. tick. tick. tick.' }, { kind: 'message', speaker: 'scout', text: 'That is everything. And that is an alarm clock. DRIVE.', tone: 'warning' }, { kind: 'ping', x: 9, y: 62 }] },
    {
      id: 'ring', when: { kind: 'all', of: [{ kind: 'objective', id: 'tanks', delay: 26 }, { kind: 'objective', id: 'plans', delay: 26 }] },
      do: [
        { kind: 'ambient', lighting: 'lamplight', seconds: 0.4, vision: 1 },
        { kind: 'wake', tag: 'sleepers', hunt: true },
        { kind: 'message', speaker: 'rival', text: 'WHO IS IN MY... Those are MY TANKS! Everybody up! UP!', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'around', text: 'Right-click to walk. Queue several points with Shift + right-click to lead the squad around a rug.', when: { kind: 'time', at: 12 }, until: { kind: 'seconds', seconds: 10 } },
  ],
  parTime: 420,
};
