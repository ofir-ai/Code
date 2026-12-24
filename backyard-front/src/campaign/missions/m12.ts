import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * A garden table's worth of patio at night. The base sits in the middle, the
 * ants may come from any side, and only light shows them in time.
 */
export const mission12: MissionDef = {
  id: 12,
  title: 'Backyard After Dark',
  focus: 'Night defence',
  briefing: {
    situation:
      'The house lights went out and the ants did not. We cannot see past our own noses, and they do not need to. Sunrise is eight minutes away.',
    orders: [
      'Put up four Light Posts around the base.',
      'Survive until sunrise.',
    ],
    advice: [
      'A Light Post sees as far at night as by day. Your soldiers see barely half of that.',
      'Set patrols between the posts: select a squad, press P and click the far end.',
      'Attacks come from all four sides, seldom from the same one twice in a row.',
    ],
  },
  debrief:
    'Sunrise at last. Somebody counted the ants and then asked to be moved to a desk. The Light Posts stay up: morale prefers them.',
  map: {
    width: 86,
    height: 86,
    seed: 122,
    base: 'patio',
    backdrop: 'house',
    patches: [
      { surface: 'lawn', shape: 'rect', x: 0, y: 0, w: 86, h: 14, rough: 2 },
      { surface: 'lawn', shape: 'rect', x: 0, y: 0, w: 12, h: 86, rough: 2 },
      { surface: 'moss', shape: 'path', points: [at(12, 30), at(30, 30), at(56, 30), at(85, 29)], width: 2 },
      { surface: 'moss', shape: 'path', points: [at(12, 58), at(34, 58), at(60, 58), at(85, 58)], width: 2 },
      { surface: 'moss', shape: 'path', points: [at(28, 13), at(28, 40), at(29, 85)], width: 2 },
      { surface: 'moss', shape: 'path', points: [at(58, 13), at(58, 40), at(57, 85)], width: 2 },
      { surface: 'wood', shape: 'circle', x: 43, y: 44, r: 11, rough: 0.2 },
      { surface: 'dirt', shape: 'circle', x: 71, y: 73, r: 6, rough: 1.4 },
      { surface: 'water', shape: 'circle', x: 73, y: 19, r: 5, rough: 1 },
    ],
    hills: [
      { x: 8, y: 8, r: 10, height: 1.2 },
      { x: 6, y: 74, r: 8, height: 1 },
      { x: 71, y: 73, r: 7, height: 0.6 },
    ],
    hoses: [],
    props: [
      prop('lantern', 43, 35.5),
      prop('flowerpot', 22, 24, { scale: 1.2, variant: 1 }),
      prop('flowerpot', 64, 66, { scale: 1.2, variant: 0 }),
      prop('flowerpotSmall', 63, 26, { variant: 2 }),
      prop('flowerpotSmall', 22, 64, { variant: 1 }),
      ...wall('planterBox', 34, 20, 50, 20, 3, 8),
      ...wall('planterBox', 36, 72, 50, 72, 3, 7),
      prop('boot', 70, 42, { rot: 1.4 }),
      prop('ball', 16, 44, { variant: 3 }),
      ...props('brick', [[30, 36, 0.8], [56, 52, 0.8], [56, 36, -0.8], [30, 52, -0.8]]),
      ...props('toyBlock', [[43, 26, 0.2], [43, 62, 0.5], [24, 44, 0.4], [62, 46, 0.1]]),
      ...props('pebble', [[18, 34], [68, 54], [36, 80], [52, 14], [78, 34], [14, 58]]),
      ...props('acorn', [[33, 27], [53, 60], [75, 62]]),
      ...props('mushroom', [[5, 12], [12, 4], [4, 70]]),
      ...strew(['leaf', 'twig', 'bottleCap'], 121, 14, 16, 70, 68, 40),
      ...strew(['grassTuft', 'clover', 'daisy'], 122, 2, 2, 82, 11, 30),
      ...strew(['grassTuft', 'clover'], 123, 2, 14, 9, 70, 26),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank'],
    unitCap: 50,
    visionScale: 0.55,
    lighting: 'night',
  },
  start: {
    plastic: 420,
    power: 60,
    camera: at(43, 45),
    units: [
      { unit: 'worker', x: 43, y: 50, count: 5 },
      { unit: 'trooper', x: 40, y: 38, count: 8, tag: 'squad' },
      { unit: 'medic', x: 46, y: 38, tag: 'squad' },
    ],
    buildings: [
      { building: 'hq', tx: 41, ty: 43 },
      { building: 'barracks', tx: 35, ty: 42 },
      { building: 'power', tx: 47, ty: 41 },
      { building: 'burrow', tx: 6, ty: 5, tag: 'lawn-burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 47, y: 50, amount: 2100 },
      { node: 'toyRobot', x: 38.5, y: 50.5, amount: 1700 },
      { node: 'toyCastle', x: 70, y: 73, amount: 2000 },
      { node: 'crumbs', x: 22, y: 8, amount: 300 },
      { node: 'crumbs', x: 6, y: 28, amount: 300 },
    ],
  },
  zones: [],
  ants: {
    foragersPerNest: 2,
    garrison: { antSoldier: 2 },
    waves: [
      { id: 'n1', label: 'Shapes in the north', at: 105, warning: 20, from: at(43, 4), units: { antSoldier: 6 }, via: [at(29, 18)], target: 'hq' },
      { id: 'e1', label: 'Shapes in the east', at: 165, warning: 20, from: at(82, 44), units: { antSoldier: 7, antSpitter: 1 }, target: 'hq' },
      { id: 's1', label: 'Shapes in the south', at: 225, warning: 20, from: at(43, 82), units: { antSoldier: 7, antSpitter: 3 }, via: [at(56, 74)], target: 'hq' },
      { id: 'w1', label: 'Shapes in the west', at: 285, warning: 20, major: true, from: at(4, 44), units: { antSoldier: 9, antSpitter: 3 }, target: 'hq' },
      { id: 'n2', label: 'Movement in the north', at: 345, warning: 20, from: at(58, 4), units: { antSoldier: 8, antSpitter: 2 }, via: [at(58, 18)], target: 'hq' },
      { id: 's2', label: 'Movement in the south', at: 365, warning: 20, from: at(29, 82), units: { antSoldier: 8, antSpitter: 2 }, target: 'hq' },
      { id: 'e2', label: 'Last rush, east', at: 425, warning: 25, major: true, from: at(82, 58), units: { antSoldier: 9, antSpitter: 3, antMajor: 1 }, target: 'hq' },
      { id: 'w2', label: 'Last rush, west', at: 432, warning: 25, major: true, from: at(4, 58), units: { antSoldier: 8, antSpitter: 3 }, target: 'hq' },
    ],
  },
  objectives: [
    { id: 'lights', kind: 'build', building: 'lightpost', count: 4, text: 'Put up four Light Posts', hint: 'One on each side, about ten tiles out from the Command Post.', markers: [at(43, 30), at(56, 44), at(43, 58), at(29, 46)] },
    { id: 'dawn', kind: 'survive', seconds: 480, text: 'Survive until sunrise', hint: 'Watch the warnings and keep a reserve in the middle.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The Command Post was lost in the dark. Nobody even saw who did it, but there is a theory.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'I have posts, I have bulbs, I have a very long cable. Four lights, one on each side, and we can see them coming.' }] },
    { id: 'lit', when: { kind: 'objective', id: 'lights', delay: 1 }, do: [{ kind: 'grant', plastic: 100, power: 20 }, { kind: 'message', speaker: 'scout', text: 'Much better. Now I can see exactly how many there are. Can we turn it off again?', tone: 'success' }] },
    { id: 'patrol', when: { kind: 'time', at: 135 }, do: [{ kind: 'message', speaker: 'command', text: 'Do not stand around in a clump. Patrols, two of them, between the lights. Surprise is only fun when we do it.' }] },
    { id: 'half', when: { kind: 'time', at: 245 }, do: [{ kind: 'message', speaker: 'field', text: 'Halfway to sunrise. The birds are up already, and the birds are on our side. Mostly.' }] },
    { id: 'last', when: { kind: 'time', at: 402 }, do: [{ kind: 'message', speaker: 'scout', text: 'East and west together, and something heavy in the east. This is the last of the dark. Hold on.', tone: 'warning' }, { kind: 'ping', x: 80, y: 57, tone: 'warning' }, { kind: 'ping', x: 6, y: 57, tone: 'warning' }] },
  ],
  tips: [
    { id: 'light', text: 'Press B, then L, for a Light Post. Each costs a little power.', keys: ['B', 'L'], until: { kind: 'uiEvent', event: 'placementStarted' } },
    { id: 'patrol', text: 'Select a squad, press P and click a second light: they walk back and forth and engage on sight.', keys: ['P'], when: { kind: 'time', at: 60 }, until: { kind: 'uiEvent', event: 'patrolOrdered' } },
  ],
  parTime: 500,
};
