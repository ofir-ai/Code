import type { MissionDef } from '../../shared/mission';
import { anthill, at, prop, props, raids, strew, wall } from './kit';

const HILL = anthill(66, 63, [[50, 50], [56, 45]], 5);

const NORTH = [at(44, 3), at(42, 16), at(43, 30), at(43, 40)];
const EAST = [at(85, 30), at(70, 34), at(56, 38), at(46, 41)];
const WEST = [at(3, 34), at(16, 38), at(30, 40), at(40, 41)];
const SOUTH = [at(24, 77), at(28, 64), at(36, 54), at(42, 46)];

/**
 * One night under the porch light. Tan squads come out of the dark from four
 * sides, and somewhere out there somebody plays our own march backwards.
 */
export const mission34: MissionDef = {
  id: 34,
  title: 'The Porch Light',
  focus: 'Night defence',
  briefing: {
    situation:
      'The sun went down at nine. By ten past, three sentries had stopped answering. There is one light in the whole backyard, over the porch, with moths around it, and we are standing right under it. We cannot see them. They can see us very well.',
    orders: [
      'Set up three Light Posts around the base.',
      'Hold out until sunrise.',
    ],
    advice: [
      'What a Light Post sees, a Gun Nest hits. Put them in pairs.',
      'They come from every side, but never from all sides at once. Keep one squad in the middle and run.',
      'Longshots shoot as far as a Light Post shines.',
    ],
  },
  debrief:
    'The sun came up at a quarter to six and found us still here. The three sentries were tied to a daisy, back to back, unhurt, and very embarrassed. Dash found the gramophone. The record on it was ours.',
  map: {
    width: 88,
    height: 80,
    seed: 134,
    base: 'lawn',
    backdrop: 'house',
    patches: [
      { surface: 'patio', shape: 'circle', x: 43, y: 41, r: 14, rough: 0.6 },
      { surface: 'dirt', shape: 'path', points: [...NORTH], width: 4 },
      { surface: 'dirt', shape: 'path', points: [...EAST], width: 4 },
      { surface: 'dirt', shape: 'path', points: [...WEST], width: 4 },
      { surface: 'dirt', shape: 'path', points: [...SOUTH], width: 4 },
      { surface: 'mulch', shape: 'circle', x: 16, y: 16, r: 9, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 64, y: 16, r: 8, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 12, y: 60, r: 8, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 76, y: 50, r: 6, rough: 2 },
    ],
    hills: [{ x: 43, y: 41, r: 18, height: 0.7, plateau: 0.75 }, { x: 76, y: 12, r: 10, height: 1.2, plateau: 0.4 }],
    hoses: [{ points: [at(88, 62), at(80, 60), at(72, 57), at(64, 60)], color: 'green' }],
    props: [
      prop('lantern', 43, 34, { scale: 1.5 }),
      ...wall('planterBox', 27, 28, 35, 24, 2.4, 9),
      ...wall('planterBox', 51, 24, 59, 28, 2.4, 9),
      ...wall('planterBox', 26, 52, 32, 58, 2.4, 9),
      ...wall('planterBox', 54, 57, 60, 51, 2.4, 9),
      prop('gnome', 20, 26, { variant: 2 }), prop('gnome', 66, 44, { variant: 0 }), prop('gnome', 38, 68, { variant: 1 }),
      prop('stump', 72, 24), prop('stump', 12, 46),
      prop('flowerpot', 8, 8, { variant: 1 }), prop('flowerpotTipped', 58, 70, { rot: 0.7 }),
      prop('boot', 28, 12, { rot: 1.1 }), prop('bucket', 80, 72, { variant: 1 }),
      ...props('rock', [[50, 16], [34, 12], [70, 40], [22, 44], [46, 62], [20, 70], [78, 36]]),
      ...props('mushroom', [[14, 12], [19, 18], [62, 74], [68, 71], [84, 20]]),
      ...props('pebble', [[48, 22], [38, 20], [62, 33], [24, 36], [33, 62]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 341, 2, 2, 84, 76, 130),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'barricade', 'gunnest', 'lightpost', 'tower', 'zapper'],
    units: ['worker', 'trooper', 'medic', 'gunner', 'lobber', 'marksman'],
    upgrades: ['locker'],
    unitCap: 50,
    lighting: 'night',
    visionScale: 0.6,
    eerie: true,
  },
  start: {
    plastic: 520,
    power: 40,
    camera: at(43, 42),
    units: [
      { unit: 'worker', x: 41, y: 47, count: 7 },
      { unit: 'trooper', x: 43, y: 37, count: 8 },
      { unit: 'gunner', x: 47, y: 38, count: 2 },
      { unit: 'medic', x: 39, y: 39 },
      { unit: 'trooper', x: 75, y: 11, count: 4, faction: 'tan', guard: { radius: 6 } },
      { unit: 'gunner', x: 78, y: 14, faction: 'tan', guard: { radius: 5 } },
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 41, ty: 41 },
      { building: 'barracks', tx: 35, ty: 40, upgrades: ['locker'] },
      { building: 'power', tx: 48, ty: 44 },
      { building: 'power', tx: 77, ty: 9, faction: 'tan', tag: 'gramophone' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyRobot', x: 37, y: 49, amount: 2200 },
      { node: 'toyTruck', x: 52, y: 50, amount: 2200 },
      { node: 'batteryPack', x: 53, y: 34, amount: 900 },
      ...HILL.nodes,
    ],
  },
  zones: [],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'lights', kind: 'build', building: 'lightpost', count: 3, text: 'Set up three Light Posts', hint: 'Out on the dirt paths, a little further than the guns reach.', markers: [at(42, 25), at(60, 37), at(26, 40)] },
    { id: 'night', kind: 'survive', seconds: 480, text: 'Hold out until sunrise', hint: 'Watch the paths. Whoever comes from the dark comes along one of them.' },
    { id: 'gramophone', kind: 'destroy', tag: 'gramophone', count: 1, optional: true, text: 'Silence the gramophone', hint: 'North-east, on the rise. It plays our own march, backwards.' },
  ],
  fail: [{ kind: 'noHq', finished: true, reason: 'The Command Post went dark, and then the porch light did.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'Mold here. I counted the sentries at nine and at ten past. I do not like the difference. Light Posts, please. Everywhere.' }] },
    { id: 'march', when: { kind: 'time', at: 28 }, do: [{ kind: 'message', speaker: 'unknown', text: '(far away, a gramophone plays a march. It is ours. It is going backwards.)' }, { kind: 'ping', x: 77, y: 10 }] },
    { id: 'umber', when: { kind: 'time', at: 48 }, do: [{ kind: 'message', speaker: 'rival', text: 'Good evening, Resin. Do you know how small you look from out here?', tone: 'warning' }] },
    ...raids('night', [75, 125, 170, 215, 260, 300, 340, 380, 415, 450], (i) => [
      { units: [['trooper', 3 + Math.ceil(i * 0.45)], ['gunner', i > 1 ? 1 : 0], ['medic', i > 4 ? 1 : 0]], path: [NORTH, EAST, WEST, SOUTH][(i * 3 + (i > 3 ? 1 : 0)) % 4], text: ['Something moved in the north. It had a helmet on.', '', 'More of them, and not from where they came before.', '', 'They have brought a machine gun. I can hear it breathing.'][i] || undefined },
      ...(i >= 5 ? [{ units: [['trooper', 2 + Math.floor(i / 3)], ['lobber', 1]] as [('trooper' | 'lobber'), number][], path: [WEST, SOUTH, NORTH, EAST][i % 4], text: i === 5 ? 'Two sides at once now! Middle squad, pick one!' : undefined }] : []),
    ]),
    { id: 'half', when: { kind: 'time', at: 240 }, do: [{ kind: 'message', speaker: 'scout', text: 'Half the night is over. There is a moth on the porch light the size of a tank. I am not going to tell anybody what it is doing to the shadows.' }] },
    { id: 'silent', when: { kind: 'destroyed', tag: 'gramophone' }, do: [{ kind: 'grant', plastic: 200 }, { kind: 'message', speaker: 'scout', text: 'Got the gramophone. Now it is quiet. I am not sure that is better.', tone: 'success' }] },
    { id: 'dawn', when: { kind: 'time', at: 430 }, do: [{ kind: 'ambient', lighting: 'dawn', seconds: 45, vision: 0.9 }, { kind: 'message', speaker: 'command', text: 'There. Behind the hedge. That grey is the most beautiful colour I have ever seen. One more minute, all of you!', tone: 'success' }] },
  ],
  tips: [
    { id: 'light', text: 'Light Posts are in the build menu under L. They need a Battery Station.', keys: ['B', 'L'], when: { kind: 'time', at: 6 }, until: { kind: 'objective', id: 'lights' } },
  ],
  parTime: 481,
};
