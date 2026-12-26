import type { MissionDef, TriggerDef, UnitSpawn } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/** The way of the vacuum: out of its dock, along the rug, right through the Tan camp and off under the sofa. */
const ROUND = [at(11, 13), at(33, 13), at(33, 41), at(78, 41), at(78, 66), at(105, 66)];
/** The second round begins when somebody comes down the stairs. */
const AGAIN = [at(105, 66), at(99, 59), at(99, 36)];

const tan = (unit: UnitSpawn['unit'], x: number, y: number, count: number, radius = 6): UnitSpawn => ({ unit, x, y, count, faction: 'tan', guard: { radius }, facing: Math.PI });
const beat = (unit: UnitSpawn['unit'], count: number, ...points: [number, number][]): UnitSpawn => ({ unit, x: points[0][0], y: points[0][1], count, faction: 'tan', patrol: points.slice(1).map(([x, y]) => at(x, y)) });

/** Somebody notices three missing heroes sooner or later. */
const hunters = [170, 240, 310, 380, 450, 520, 590].map((time, i): TriggerDef => ({
  id: `hunt-${i + 1}`,
  when: { kind: 'time', at: time },
  do: [
    { kind: 'spawnUnits', units: [
      { unit: 'trooper', x: 40, y: 80, count: 5 + i * 2, faction: 'tan', march: [at(24, 78), at(9, 74), at(14, 40), at(14, 20), at(46, 40), at(80, 60)] },
      ...(i > 2 ? [{ unit: 'tank' as const, x: 46, y: 80, count: i - 1, faction: 'tan' as const, march: [at(24, 78), at(9, 74), at(14, 40), at(14, 20), at(46, 40), at(80, 60)] }] : []),
      { unit: 'gunner', x: 43, y: 80, count: 2 + i, faction: 'tan', march: [at(24, 78), at(9, 74), at(14, 40), at(14, 20), at(46, 40), at(80, 60)] },
    ] },
    ...(i === 0 ? [{ kind: 'message' as const, speaker: 'scout' as const, text: 'Search party, coming in from the south. They know that somebody is here.', tone: 'warning' as const }, { kind: 'ping' as const, x: 40, y: 78, tone: 'warning' as const }] : []),
  ],
}));

/**
 * The living room at night, lit by a television nobody turned off. Three
 * heroes, no base, and one machine that does not care about colours.
 */
export const mission24: MissionDef = {
  id: 24,
  title: 'The Late Show',
  focus: 'Three heroes',
  briefing: {
    situation:
      'Colonel Umber keeps the power for the whole Tan army in the living room: three Battery Stations, guarded all night, by the light of a television that somebody forgot. An army would not get ten steps. Three might. Sprue, Dash and Mold go in under the door. In the corner stands something round, with a green light. It is asleep.',
    orders: [
      'Destroy the three Battery Stations.',
      'Bring at least two of the three heroes back out through the gap by the sofa.',
    ],
    advice: [
      'The camp on the rug is too strong for three. The vacuum in the north-west corner is not three. Stand on its button until it wakes up, and then do not stand in front of it.',
      'Dash sees furthest and finds mines. Mold breaks walls and stations. Sprue takes the bullets. Heroes recover when nobody is shooting at them.',
      'Its lane is drawn on the floor before it moves. Whatever is on it, green or tan, ends up in the bag.',
      'Go around what you do not have to fight.',
    ],
  },
  debrief:
    'Three Battery Stations gone, three heroes home, and one vacuum full of tan soldiers, who can be heard inside, arguing. In the morning somebody found the television on, a light on, and the rug cleaner than ever. Nobody in the house has an explanation. We have agreed not to offer one.',
  map: {
    width: 112,
    height: 86,
    seed: 124,
    base: 'wood',
    backdrop: 'lounge',
    patches: [
      { surface: 'rug', shape: 'rect', x: 27, y: 26, w: 58, h: 31, rough: 0 },
      { surface: 'carpet', shape: 'rect', x: 4, y: 6, w: 14, h: 14, rough: 0 },
      { surface: 'carpet', shape: 'rect', x: 84, y: 4, w: 26, h: 20, rough: 0 },
    ],
    hills: [],
    hoses: [{ points: [at(96, 0), at(94, 6), at(88, 9), at(86, 3), at(82, 0)], color: 'cable' }],
    props: [
      // Television stand along the north wall, sofa feet in the south-east.
      ...wall('cupboard', 44, 4, 74, 4, 5, 15),
      prop('chairLeg', 90, 80, { scale: 1.3 }), prop('chairLeg', 108, 80, { scale: 1.3 }), prop('chairLeg', 90, 58, { scale: 1.3 }), prop('chairLeg', 108, 56, { scale: 1.3 }),
      // Coffee table.
      prop('chairLeg', 40, 60), prop('chairLeg', 54, 60), prop('chairLeg', 40, 72), prop('chairLeg', 54, 72),
      prop('cushion', 20, 34, { rot: 0.4, variant: 0 }),
      prop('cushion', 70, 76, { rot: 0.9, variant: 1 }),
      prop('cushion', 46, 28, { rot: 0.2, variant: 2 }),
      prop('toyTrain', 20, 54, { rot: 0.5, variant: 0 }),
      prop('book', 14, 62, { rot: 0.3, variant: 1 }), prop('book', 24, 66, { rot: 1.2, variant: 3 }), prop('book', 86, 34, { rot: 0.8, variant: 2 }), prop('book', 84, 26, { rot: 0.2, variant: 4 }),
      prop('slipper', 66, 54, { rot: 0.6, variant: 0 }), prop('slipper', 46, 50, { rot: 1.5, variant: 0 }),
      prop('yarn', 68, 30, { variant: 1 }), prop('yarn', 100, 30, { variant: 0 }),
      prop('mug', 24, 24, { variant: 2 }), prop('mug', 88, 50, { variant: 0 }),
      prop('powerStrip', 80, 12, { rot: 1.5 }),
      ...props('toyBlock', [[10, 46, 0.3], [28, 62, 0.7], [52, 33, 0.2], [68, 50, 0.6], [90, 44, 0.4]]),
      ...props('dice', [[16, 28, 0.4], [44, 78, 0.8], [90, 28, 0.3], [70, 24, 0.5]]),
      ...props('crayon', [[24, 46, 0.6], [66, 14, 1.9], [30, 76, 0.3], [84, 78, 1.1]]),
      ...props('marble', [[12, 36], [50, 20], [72, 58], [98, 12], [20, 74]]),
      ...props('domino', [[52, 48, 0.4], [53.4, 48.6, 0.5], [54.8, 49.4, 0.7]]),
      ...strew(['dust', 'paperclip', 'dust', 'cereal'], 241, 2, 2, 108, 82, 90),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'tv', visionScale: 0.75, eerie: true },
  start: {
    plastic: 0,
    power: 0,
    camera: at(9, 72),
    units: [
      { unit: 'sprue', x: 9, y: 71, tag: 'hero' },
      { unit: 'dash', x: 11.4, y: 70, tag: 'hero' },
      { unit: 'mold', x: 8, y: 74, tag: 'hero' },
      { unit: 'medic', x: 6, y: 72 },
      // Between the door and the dock.
      beat('trooper', 4, [14, 50], [14, 30], [24, 20]),
      tan('trooper', 12, 24, 4, 4), tan('gunner', 7, 27, 1, 4),
      tan('gunner', 20, 12, 2, 4), tan('trooper', 21, 16, 2, 4),
      // The camp on the rug: far too much for three.
      tan('gunner', 56, 38, 3, 4), tan('gunner', 60, 45, 3, 4),
      tan('trooper', 50, 39, 6, 4), tan('trooper', 64, 42, 6, 4),
      tan('rocketeer', 57, 42, 3, 4),
      tan('medic', 58, 42, 2, 4),
      // Around the camp.
      beat('trooper', 5, [36, 24], [66, 22], [84, 30]), beat('gunner', 1, [38, 22], [66, 20], [84, 28]),
      beat('trooper', 5, [30, 64], [60, 64], [62, 78], [34, 78]),
      // By the television.
      tan('trooper', 93, 20, 5, 5), tan('marksman', 103, 10, 1, 4), tan('gunner', 91, 9, 3, 4), tan('rocketeer', 97, 18, 2, 4), tan('medic', 96, 11, 1, 3),
      // Under the sofa.
      tan('trooper', 97, 69, 5, 5), { unit: 'tank', x: 94, y: 63, count: 2, faction: 'tan', guard: { radius: 5 }, facing: -Math.PI / 2 }, tan('gunner', 103, 69, 2, 4), tan('thumper', 104, 77, 1, 3), tan('medic', 100, 77, 1, 3),
      // Prisoners inside the train tunnel under the coffee table.
      { unit: 'rocketeer', x: 46, y: 66, count: 2, stranded: true, tag: 'crew' },
      { unit: 'gunner', x: 48, y: 68, count: 2, stranded: true, tag: 'crew' },
      tan('trooper', 50, 65, 2, 4),
    ],
    buildings: [
      { building: 'power', tx: 57, ty: 40, faction: 'tan', tag: 'station' },
      { building: 'bunker', tx: 51, ty: 42, faction: 'tan' },
      { building: 'bunker', tx: 62, ty: 38, faction: 'tan' },
      { building: 'gunnest', tx: 45, ty: 40, faction: 'tan' },
      { building: 'gunnest', tx: 68, ty: 42, faction: 'tan' },
      { building: 'power', tx: 97, ty: 13, faction: 'tan', tag: 'station' },
      { building: 'gunnest', tx: 90, ty: 13, faction: 'tan' }, { building: 'bunker', tx: 95, ty: 8, faction: 'tan' }, { building: 'gunnest', tx: 101, ty: 17, faction: 'tan' },
      { building: 'power', tx: 100, ty: 72, faction: 'tan', tag: 'station' },
      { building: 'gunnest', tx: 95, ty: 74, faction: 'tan' }, { building: 'bunker', tx: 101, ty: 66, faction: 'tan' },
    ],
    nodes: [],
    mines: [[17, 20], [14.5, 21], [8, 21], [92, 19], [95, 21], [98, 19.5], [92, 70], [94, 72.5]].map(([x, y]) => ({ x, y })),
  },
  zones: [
    { id: 'dock', label: 'The button', x: 11, y: 18.4, radius: 2.6, capturable: true, captureTime: 14 },
    { id: 'gap', label: 'Gap by the sofa', x: 107, y: 44, radius: 3.5 },
  ],
  hazards: [
    { id: 'round', kind: 'vacuum', label: 'The vacuum', path: ROUND, again: AGAIN, speed: 3.1, warning: 10, width: 8, length: 8 },
  ],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [] },
  objectives: [
    { id: 'wake', kind: 'capture', zones: ['dock'], text: 'Press the button of the vacuum', hint: 'North-west corner, next to the green light. Somebody has to stand on it for a while.' },
    { id: 'stations', kind: 'destroy', tag: 'station', count: 3, text: 'Destroy the three Battery Stations', hint: 'One in the camp on the rug, one by the television, one under the sofa.' },
    { id: 'out', kind: 'reach', zone: 'gap', tag: 'hero', count: 2, text: 'Leave through the gap by the sofa', hint: 'East wall. Two heroes at least, and do not stop on the way.', after: ['stations'] },
    { id: 'crew', kind: 'rescue', tag: 'crew', count: 4, optional: true, text: 'Free the prisoners under the coffee table', hint: 'Two Corkers and two Rattlers would be of use tonight.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'hero', minAlive: 2, reason: 'Two of the three did not make it, and the television is still on.' },
    { kind: 'noUnits', reason: 'Nobody came back out of the living room.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'scout', text: 'We are in. It is dark, and then it is blue, and then it is dark. There is a camp on the rug. I stopped counting at twenty.' }] },
    { id: 'eye', when: { kind: 'time', at: 16 }, do: [{ kind: 'reveal', x: 11, y: 13, radius: 6, seconds: 8 }, { kind: 'ping', x: 11, y: 13 }, { kind: 'message', speaker: 'engineer', text: 'See the green light in the corner? I have seen one of those work. It took a marble, a sock and most of a platoon.' }] },
    {
      id: 'press', when: { kind: 'objective', id: 'wake', delay: 0.5 },
      do: [
        { kind: 'startHazard', hazard: 'round' },
        { kind: 'message', speaker: 'engineer', text: 'The light went red. It is awake. OFF THE LANE! Everybody off the lane!', tone: 'warning' },
        { kind: 'ping', x: 33, y: 13, tone: 'warning' },
      ],
    },
    { id: 'camp', when: { kind: 'hazardAt', hazard: 'round', progress: 0.42 }, do: [{ kind: 'reveal', x: 58, y: 42, radius: 12, seconds: 14 }, { kind: 'ping', x: 56, y: 41, moveCamera: true }, { kind: 'message', speaker: 'rival', text: 'What is that light? Hold your ground! It is only a... LEAVE THE GROUND!', tone: 'warning' }] },
    { id: 'after', when: { kind: 'hazardAt', hazard: 'round', progress: 0.8 }, do: [{ kind: 'message', speaker: 'field', text: 'Thirty tan soldiers and a bunker, one pass. I will never be that good. Two stations left.', tone: 'success' }] },
    { id: 'crew', when: { kind: 'rescued', tag: 'crew' }, do: [{ kind: 'message', speaker: 'field', text: 'Corkers! My people! They made you guard a coaster. We will talk about it later.', tone: 'success' }] },
    {
      id: 'lights', when: { kind: 'objective', id: 'stations', delay: 1.5 },
      do: [
        { kind: 'ambient', lighting: 'lounge', seconds: 0.5, vision: 1 },
        { kind: 'spawnUnits', units: [
          { unit: 'trooper', x: 40, y: 80, count: 8, faction: 'tan', march: [at(62, 70), at(84, 58), at(106, 46)] },
          { unit: 'gunner', x: 44, y: 80, count: 3, faction: 'tan', march: [at(62, 70), at(84, 58), at(106, 46)] },
        ] },
        { kind: 'startHazard', hazard: 'round' },
        { kind: 'message', speaker: 'scout', text: 'LIGHTS! Somebody is on the stairs, and the round thing is awake again! Out, by the sofa, before anybody sees us standing up!', tone: 'warning' },
        { kind: 'ping', x: 107, y: 44 },
      ],
    },
    ...hunters,
  ],
  tips: [
    { id: 'heroes', text: 'Heroes recover by themselves when they have not been hit for a while. Step back, wait, go again.', when: { kind: 'time', at: 8 }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'lane', text: 'The striped lane shows where the vacuum will go.', when: { kind: 'objective', id: 'wake', delay: 1 }, until: { kind: 'seconds', seconds: 10 } },
  ],
  parTime: 360,
};
