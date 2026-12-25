import type { HazardDef, MissionDef } from '../../shared/mission';
import { at, prop, props, strew } from './kit';

/** One pass of the mower across the lawn, from one side of the map to the other. */
const lane = (n: number, y: number, start: number, east: boolean): HazardDef => ({
  id: `lane-${n}`,
  label: 'Lawn mower',
  path: east ? [at(-12, y), at(120, y)] : [at(120, y), at(-12, y)],
  speed: 6.5,
  at: start,
  warning: 32,
});

/**
 * A whole lawn, freshly due for mowing. The patio in the south is safe. The
 * mower comes back lane by lane, always one lane closer, and takes everything
 * with it: grass, toys, ants and anybody who did not look up.
 */
export const mission17: MissionDef = {
  id: 17,
  title: 'Mowing Day',
  focus: 'Timing',
  briefing: {
    situation:
      'Morning, and the ants are leaving the lawn in long rows, away from the shed. We would like to know why. We will not get the chance to ask: it is Saturday, and on Saturdays the lawn gets mown. Nine of our lookouts are still camped out there in the tall grass.',
    orders: [
      'Bring in at least six of the nine lookouts before their lane is mown.',
      'Hold the patio until the mower has done all five lanes and the last ants are beaten.',
    ],
    advice: [
      'The mower starts with the far lane and comes one lane closer every time. The striped lane is the next one. Whatever stands in it when the timer runs out is gone.',
      'It does not take sides. Ants that walk in the striped lane save you the ammunition, as long as nobody shoots at them first.',
      'The best toys lie farthest out. Send Haulers while a lane is quiet and call them back in time.',
      'Nothing of yours that stands on the patio can be hit. Build there.',
    ],
  },
  debrief:
    'Five lanes, very straight. Nobody asked how the mower feels about ants, but it was thorough. The ones that got past us did not even look back. They were not attacking. They were running.',
  map: {
    width: 108,
    height: 86,
    seed: 117,
    base: 'lawn',
    backdrop: 'house',
    patches: [
      { surface: 'patio', shape: 'rect', x: 0, y: 61, w: 108, h: 25, rough: 0 },
      { surface: 'tallgrass', shape: 'rect', x: 0, y: 1, w: 108, h: 12, rough: 2.4 },
      { surface: 'tallgrass', shape: 'circle', x: 16, y: 22, r: 8, rough: 2.4 },
      { surface: 'tallgrass', shape: 'circle', x: 52, y: 24, r: 9, rough: 2.6 },
      { surface: 'tallgrass', shape: 'circle', x: 90, y: 28, r: 9, rough: 2.4 },
      { surface: 'tallgrass', shape: 'circle', x: 30, y: 37, r: 7, rough: 2.2 },
      { surface: 'tallgrass', shape: 'circle', x: 72, y: 41, r: 7, rough: 2.2 },
      { surface: 'tallgrass', shape: 'circle', x: 100, y: 48, r: 6, rough: 1.8 },
      { surface: 'dirt', shape: 'circle', x: 56, y: 5, r: 4, rough: 1.4 },
      { surface: 'dirt', shape: 'path', points: [at(54, 60), at(50, 50), at(58, 40), at(54, 28)], width: 3, rough: 1 },
    ],
    hills: [],
    hoses: [],
    props: [
      // Everything solid stands on the patio or at its edge. The lawn is clear, for now.
      prop('planterBox', 9, 84, { w: 16, h: 3 }),
      prop('planterBox', 99, 84, { w: 16, h: 3 }),
      prop('flowerpot', 5, 66, { variant: 0 }),
      prop('flowerpot', 103, 67, { variant: 2 }),
      prop('flowerpotSmall', 10, 70.5, { variant: 1 }),
      prop('flowerpotSmall', 98, 71.5, { variant: 3 }),
      prop('benchLeg', 82, 72),
      prop('benchLeg', 82, 81),
      prop('benchLeg', 94, 78),
      prop('wateringCan', 22, 80, { rot: 0.3 }),
      prop('ball', 34, 83, { variant: 1 }),
      prop('bucket', 73, 83, { variant: 0 }),
      ...props('brick', [[30, 65, 0.1], [42, 64.5, -0.1], [66, 64.5, 0.1], [78, 65, -0.05]]),
      ...props('toyBlock', [[18, 65, 0.3], [90, 66, -0.3]]),
      ...strew(['daisy', 'clover', 'clover', 'grassTuft'], 171, 1, 2, 106, 57, 150),
      ...strew(['leaf', 'petal'], 172, 2, 62, 104, 22, 24),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'halftrack', 'buggy'],
    upgrades: ['annex', 'locker'],
    unitCap: 60,
    lighting: 'morning',
  },
  start: {
    plastic: 500,
    power: 60,
    camera: at(54, 68),
    units: [
      { unit: 'worker', x: 50, y: 77, count: 6 },
      { unit: 'scrapHauler', x: 60, y: 78 },
      { unit: 'trooper', x: 54, y: 66, count: 7 },
      { unit: 'scout', x: 58, y: 66, count: 2 },
      { unit: 'halftrack', x: 49, y: 66 },
      // The lookouts, one camp per lane.
      { unit: 'trooper', x: 84, y: 9, count: 3, stranded: true, tag: 'lookouts' },
      { unit: 'sprayer', x: 19, y: 20, count: 3, stranded: true, tag: 'lookouts' },
      { unit: 'lobber', x: 91, y: 31, count: 3, stranded: true, tag: 'lookouts' },
      // Ants that have not noticed what day it is.
      { unit: 'antSoldier', x: 78, y: 14, count: 4, guard: { radius: 9 } },
      { unit: 'antSoldier', x: 28, y: 25, count: 5, guard: { radius: 9 } },
      { unit: 'antSpitter', x: 24, y: 17, count: 2, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 84, y: 34, count: 5, guard: { radius: 9 } },
      { unit: 'antSpitter', x: 94, y: 26, count: 3, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 44, y: 32, count: 4, patrol: [at(70, 32)] },
    ],
    buildings: [
      { building: 'hq', tx: 52, ty: 72 },
      { building: 'barracks', tx: 42, ty: 69 },
      { building: 'power', tx: 61, ty: 69 },
      { building: 'burrow', tx: 53, ty: 4, tag: 'burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 62.5, y: 82, amount: 700 },
      { node: 'toyRobot', x: 45, y: 82, amount: 700 },
      { node: 'batteryPack', x: 37, y: 74, amount: 420 },
      // Out on the lawn: the farther, the better.
      { node: 'toyTruck', x: 40, y: 54, amount: 800 },
      { node: 'toyRobot', x: 70, y: 52, amount: 800 },
      { node: 'toyTruck', x: 22, y: 42, amount: 1200 },
      { node: 'toyRobot', x: 84, y: 43, amount: 1200 },
      { node: 'batteryPack', x: 56, y: 42, amount: 500 },
      { node: 'toyTruck', x: 40, y: 20, amount: 1500 },
      { node: 'crumbs', x: 50, y: 18, amount: 300 },
      { node: 'crumbs', x: 30, y: 7, amount: 300 },
    ],
  },
  zones: [{ id: 'patio', label: 'Patio', x: 54, y: 70, radius: 11 }],
  hazards: [lane(1, 8, 170, true), lane(2, 19, 285, false), lane(3, 30, 400, true), lane(4, 41, 500, false), lane(5, 52, 600, true)],
  ants: {
    garrison: { antSoldier: 4, antSpitter: 1 },
    foragersPerNest: 3,
    waves: [
      // Long rows that walk along a lane just before it is mown ...
      { id: 'rows-1', label: 'A long row of ants', at: 152, warning: 18, from: at(98, 8), units: { antSoldier: 6, antWorker: 6 }, via: [at(64, 8), at(20, 9)], target: 'hq' },
      { id: 'rows-2', label: 'A long row of ants', at: 266, warning: 18, from: at(16, 6), units: { antSoldier: 9, antWorker: 4 }, via: [at(24, 19), at(84, 19)], target: 'hq' },
      { id: 'rows-3', label: 'A long row of ants', at: 376, warning: 18, from: at(94, 4), units: { antSoldier: 14 }, via: [at(88, 30), at(26, 30)], target: 'hq' },
      { id: 'rows-4', label: 'A long row of ants', at: 472, warning: 18, from: at(14, 6), units: { antSoldier: 16, antSpitter: 2 }, via: [at(18, 41), at(88, 41)], target: 'hq' },
      // ... and the ones that would rather go through us.
      { id: 'push-1', label: 'Ants in a hurry', at: 196, warning: 18, from: at(6, 24), units: { antSoldier: 11 }, target: 'hq' },
      { id: 'push-2', label: 'Ants in a hurry', at: 312, warning: 18, from: at(102, 34), units: { antSoldier: 14, antSpitter: 3 }, target: 'hq' },
      { id: 'push-3', label: 'Running Crushers', at: 424, warning: 18, from: at(6, 44), units: { antSoldier: 14, antSpitter: 4, antMajor: 2 }, target: 'hq' },
      { id: 'push-4', label: 'Running Crushers', at: 528, warning: 18, from: at(98, 24), units: { antSoldier: 16, antSpitter: 4, antMajor: 3 }, target: 'hq' },
      { id: 'last', label: 'Everybody at once', at: 655, warning: 30, major: true, from: at(54, 6), units: { antSoldier: 30, antSpitter: 8, antMajor: 5 }, target: 'hq' },
    ],
  },
  objectives: [
    { id: 'lookouts', kind: 'reach', zone: 'patio', tag: 'lookouts', count: 6, text: 'Bring six of the nine lookouts back to the patio', hint: 'Three camps, three lanes. The farthest one is mown first. Skaters are quick.', markers: [at(84, 10), at(20, 21), at(90, 32)] },
    { id: 'hold', kind: 'defeatWaves', waves: ['push-1', 'push-2', 'push-3', 'push-4', 'last'], text: 'Hold the patio against everything that runs from the mower', hint: 'Guns along the edge of the patio. They have to cross the open lawn to reach you.' },
    { id: 'crushed', kind: 'crush', count: 50, optional: true, text: 'Let the mower deal with 50 ants', hint: 'The long rows walk right along the striped lane. Leave them to it.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The patio was overrun by ants that only wanted to get past.' },
    { kind: 'tagLost', tag: 'lookouts', minAlive: 6, reason: 'Too many lookouts were still out there when the mower came by.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'scout', text: 'Nine lookouts, three camps, and I can hear somebody filling up the tank. Not our kind of tank. The far camp has less than three minutes.', tone: 'warning' }, { kind: 'reveal', x: 84, y: 10, radius: 4, seconds: 15 }, { kind: 'ping', x: 84, y: 10 }] },
    { id: 'first', when: { kind: 'time', at: 139 }, do: [{ kind: 'message', speaker: 'command', text: 'That was the starter cord. Far lane first. Everybody out of the stripes, and I mean everybody.', tone: 'warning' }] },
    { id: 'seen', when: { kind: 'hazardAt', hazard: 'lane-1', progress: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'It flattened the burrow. The whole burrow! Three seconds! I have been doing this job all wrong.', tone: 'success' }] },
    { id: 'half', when: { kind: 'hazardAt', hazard: 'lane-2', progress: 1 }, do: [{ kind: 'message', speaker: 'field', text: 'Two lanes done, and there is no tall grass left in them. Nobody can sneak across that any more. Including us.' }] },
    { id: 'near', when: { kind: 'time', at: 570 }, do: [{ kind: 'message', speaker: 'command', text: 'Last lane, right along the patio. Pull everything back onto the stones.', tone: 'warning' }] },
    { id: 'mown', when: { kind: 'hazardAt', hazard: 'lane-5', progress: 1 }, do: [{ kind: 'message', speaker: 'scout', text: 'Mower is off. It is so quiet. And the hedge is... moving. All of it.', tone: 'warning' }, { kind: 'ping', x: 54, y: 8, tone: 'warning' }] },
    { id: 'saved', when: { kind: 'objective', id: 'lookouts', delay: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'All the lookouts say the same thing. The ants are not coming for us. They are getting away from the shed.', tone: 'success' }, { kind: 'grant', plastic: 200 }] },
  ],
  parTime: 760,
};
