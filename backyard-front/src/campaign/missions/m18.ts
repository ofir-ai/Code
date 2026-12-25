import type { MissionDef } from '../../shared/mission';
import { at, prop, props } from './kit';

/**
 * Tunnels under the shed. The hatch is in the south-west, the deep hall in the
 * north-east. Two ways lead there: past the larders in the south, blocked by
 * two cave-ins, and through the nursery in the north.
 */
export const mission18: MissionDef = {
  id: 18,
  title: 'The Dark Below',
  focus: 'Descent',
  briefing: {
    situation:
      'Under the floorboards there is a hatch, and under the hatch there is the nest. It is empty. The guards are gone, the nursery is quiet, the lamps we lowered show nothing but tunnels. Eight of the soldiers we lost this summer are down there, wrapped up in the larders. So is whatever did the knocking.',
    orders: [
      'Find both larders and cut the eight prisoners loose.',
      'Look into the deep hall, at the far end, and make a sketch of what is in it.',
      'Bring at least five of the prisoners back up through the hatch.',
    ],
    advice: [
      'There is no base down here and nobody will follow you. Walk together.',
      'The Toy Dozer can clear the cave-ins. There is one right behind the hatch, and behind it the short way out. Consider that before you need it.',
      'Lanterns from the first expedition still burn in a few places. Remember where they are.',
      'If something gets up again after you shot it, use water, or fight it under a lantern.',
    ],
  },
  debrief:
    'The hatch is nailed shut, with a planter on top. The prisoners cannot say much about it. They say the ants worked day and night to dig away from something. They say it does not chase. It just gets up again.',
  map: {
    width: 104,
    height: 92,
    seed: 118,
    base: 'earth',
    backdrop: 'earth',
    patches: [
      // Tunnels.
      { surface: 'dirt', shape: 'path', points: [at(13, 78), at(12, 66), at(16, 55), at(28, 48)], width: 7, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(28, 48), at(40, 50), at(52, 47)], width: 6.5, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(28, 46), at(25, 34), at(28, 22)], width: 6.5, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(28, 18), at(44, 13), at(58, 17), at(70, 20), at(84, 22)], width: 7, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(52, 47), at(62, 55), at(74, 65), at(82, 68)], width: 6.5, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(82, 68), at(90, 56), at(88, 42), at(86, 24)], width: 7, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(13, 79), at(30, 82), at(48, 78), at(66, 76), at(82, 69)], width: 7, rough: 0.7 },
      { surface: 'dirt', shape: 'path', points: [at(52, 47), at(56, 34), at(58, 18)], width: 5.5, rough: 0.6 },
      // Rooms.
      { surface: 'dirt', shape: 'circle', x: 13, y: 79, r: 8.5, rough: 1.2 },
      { surface: 'dirt', shape: 'circle', x: 28, y: 47, r: 7.5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 52, y: 47, r: 7.5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 82, y: 68, r: 8, rough: 1.4 },
      { surface: 'sand', shape: 'circle', x: 28, y: 18, r: 9.5, rough: 1.6 },
      { surface: 'moss', shape: 'circle', x: 86, y: 19, r: 13, rough: 1.8 },
      { surface: 'mud', shape: 'circle', x: 91, y: 57, r: 2.4, rough: 1 },
      { surface: 'moss', shape: 'circle', x: 52, y: 47, r: 3, rough: 1.4 },
      // The two cave-ins leave no room to squeeze past.
      { surface: 'earth', shape: 'rect', x: 26, y: 74, w: 5, h: 6, rough: 0 },
      { surface: 'earth', shape: 'rect', x: 26, y: 83, w: 5, h: 6, rough: 0 },
      { surface: 'earth', shape: 'rect', x: 81, y: 47, w: 5, h: 5, rough: 0 },
      { surface: 'earth', shape: 'rect', x: 89, y: 47, w: 6, h: 5, rough: 0 },
    ],
    hills: [],
    hoses: [],
    props: [
      // Lamps the first expedition left behind.
      prop('lantern', 8, 82),
      prop('lantern', 33, 42.5),
      prop('lantern', 78, 73),
      prop('lantern', 57, 28),
      prop('lantern', 47, 75.4),
      // Roots through the ceiling, larder and nursery.
      prop('root', 10, 58.5, { rot: 0.9, w: 5 }),
      prop('root', 42, 53, { rot: 0.1, w: 5 }),
      prop('root', 22.6, 30, { rot: 1.5, w: 5 }),
      prop('root', 70, 16.6, { rot: 0.2, w: 6 }),
      prop('root', 85.4, 45, { rot: 1.45, w: 5 }),
      prop('root', 47, 81.4, { rot: -0.2, w: 6 }),
      ...props('cocoon', [[48, 42.5], [56.5, 43], [57.5, 50.4], [47, 51.5], [86, 73], [88.4, 66], [79.6, 61.8], [24, 11.4], [35, 14.6]]),
      ...props('antEgg', [[23, 15], [24.4, 16.6], [22, 17.6], [25, 20.4], [30, 13], [31.6, 14.6], [32.8, 20.6], [26, 23.6], [29, 24.4], [21.4, 20.6], [34.4, 18.4]]),
      ...props('glowcap', [[17, 73.6], [19, 58.4], [23, 52.8], [34.6, 51], [27.8, 28.6], [40.6, 10.8], [51, 17.8], [64, 22.4], [66, 61], [72, 60.4], [92.6, 49], [84.6, 34], [36, 79.6], [58, 80.6]]),
      ...props('glowcap', [[78, 11], [80.4, 8.6], [94, 12.4], [96, 20.6], [92.4, 27.6], [77, 26.4], [75.6, 17]], 1.4),
      ...props('mushroom', [[95, 24.6], [79.8, 30.4], [90.6, 8.4]]),
      ...props('pebble', [[16, 62.6], [30, 38.6], [63, 58.4], [87, 53], [45, 47], [22, 83.6], [70, 73]]),
      ...props('acorn', [[50, 42], [84.6, 63.4], [31, 53]]),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'burrow', visionScale: 0.85, eerie: true },
  start: {
    plastic: 0,
    power: 0,
    camera: at(14, 76),
    units: [
      { unit: 'trooper', x: 14, y: 76, count: 7, tag: 'squad' },
      { unit: 'sprayer', x: 11, y: 74, count: 3, tag: 'squad' },
      { unit: 'medic', x: 9, y: 78, count: 2, tag: 'squad' },
      { unit: 'dozer', x: 17, y: 80, tag: 'squad' },
      // Wrapped up in the larders.
      { unit: 'trooper', x: 52, y: 45.6, count: 4, stranded: true, tag: 'prisoners' },
      { unit: 'sprayer', x: 83, y: 70, count: 2, stranded: true, tag: 'prisoners' },
      { unit: 'lobber', x: 84.6, y: 71, count: 2, stranded: true, tag: 'prisoners' },
      // A nest with hardly anybody at home.
      { unit: 'antWorker', x: 28, y: 50, count: 4, guard: { radius: 4 } },
      { unit: 'antSoldier', x: 30, y: 45, count: 7, guard: { radius: 6 } },
      { unit: 'antSpitter', x: 26, y: 43.6, count: 2, guard: { radius: 5 } },
      { unit: 'antWorker', x: 28, y: 18, count: 7, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 27, y: 20, count: 7, guard: { radius: 6 } },
      { unit: 'antGuard', x: 28, y: 26, asleep: true, tag: 'nursery' },
      { unit: 'antSoldier', x: 49, y: 50, count: 5, guard: { radius: 5 } },
      { unit: 'antMajor', x: 54, y: 49, guard: { radius: 5 } },
      { unit: 'antSpitter', x: 63, y: 55.6, count: 3, guard: { radius: 5 } },
      { unit: 'antSoldier', x: 72, y: 64, count: 6, guard: { radius: 6 } },
      { unit: 'antGuard', x: 77, y: 66, count: 2, guard: { radius: 4 }, facing: Math.PI },
      { unit: 'antSpitter', x: 81, y: 66, count: 3, guard: { radius: 5 } },
      { unit: 'antMajor', x: 57, y: 25, asleep: true, tag: 'door-keeper' },
      // Lying on their sides along the walls. They look dead.
      { unit: 'antHollow', x: 9.8, y: 66, asleep: true, tag: 'still' },
      { unit: 'antHollow', x: 41, y: 47.6, count: 2, asleep: true, tag: 'still' },
      { unit: 'antHollow', x: 55, y: 34, count: 2, asleep: true, tag: 'still' },
      { unit: 'antHollow', x: 45, y: 13.4, count: 2, asleep: true, tag: 'still' },
      { unit: 'antHollow', x: 66, y: 17, count: 3, asleep: true, tag: 'still' },
      { unit: 'antHollow', x: 89, y: 54, count: 3, asleep: true, tag: 'still' },
      // And these wait for a sign.
      { unit: 'antHollow', x: 79, y: 13, count: 4, asleep: true, tag: 'deep' },
      { unit: 'antHollow', x: 94, y: 14, count: 4, asleep: true, tag: 'deep' },
      { unit: 'antHollow', x: 88, y: 28, count: 4, asleep: true, tag: 'deep' },
      { unit: 'antHollow', x: 66, y: 57, count: 3, asleep: true, tag: 'deep' },
      { unit: 'antHollow', x: 58, y: 78.6, count: 3, asleep: true, tag: 'deep' },
      { unit: 'antHollow', x: 26, y: 39, count: 2, asleep: true, tag: 'deep' },
    ],
    buildings: [
      { building: 'mound', tx: 27, ty: 80, tag: 'shortcut' },
      { building: 'mound', tx: 86, ty: 48, tag: 'cave-in' },
    ],
    nodes: [{ node: 'crumbs', x: 31, y: 49.6, amount: 200 }],
  },
  zones: [
    { id: 'hatch', label: 'Hatch', x: 12, y: 79, radius: 6.5 },
    { id: 'deep', label: 'Deep hall', x: 86, y: 19, radius: 6 },
  ],
  ants: {
    waves: [
      { id: 'behind', label: 'Something behind you', warning: 4, from: at(94, 18), units: { antHollow: 8 }, target: 'squad', repeat: { every: 26, growth: 1, times: 3 } },
      { id: 'ahead', label: 'Something ahead of you', warning: 14, from: at(31, 13), units: { antHollow: 8 }, target: 'squad' },
      { id: 'gallery', label: 'In the walls', warning: 6, from: at(38, 80.6), units: { antHollow: 4 }, target: 'squad' },
    ],
  },
  objectives: [
    { id: 'prisoners', kind: 'rescue', tag: 'prisoners', count: 8, text: 'Free the eight prisoners from the larders', hint: 'One larder lies east of the guard room. The other is deeper, to the south-east.', markers: [at(52, 46), at(83, 69)] },
    { id: 'deep', kind: 'reach', zone: 'deep', count: 3, text: 'Look into the deep hall', hint: 'The passage north of the second larder has caved in. The nursery side is open.', after: ['prisoners'] },
    { id: 'sketch', kind: 'hold', zones: ['deep'], seconds: 24, text: 'Stand still until the scout has sketched the hall', hint: 'Touch nothing. Wake nothing.', after: ['deep'] },
    { id: 'out', kind: 'reach', zone: 'hatch', tag: 'prisoners', count: 5, text: 'Bring five of the prisoners back to the hatch', hint: 'The shortest way is through the southern gallery, if somebody cleared it.', after: ['sketch'] },
    { id: 'shortcut', kind: 'destroy', tag: 'shortcut', count: 1, optional: true, text: 'Clear the cave-in behind the hatch', hint: 'Select the Toy Dozer and right-click the Dirt Mound east of the hatch.' },
  ],
  fail: [
    { kind: 'noUnits', reason: 'The rope came back up. Nobody was holding it.' },
    { kind: 'tagLost', tag: 'prisoners', minAlive: 5, reason: 'We went down to fetch the prisoners and lost them again.' },
    { kind: 'timeout', seconds: 260, after: 'sketch', reason: 'The last tunnel fell in with everybody still below.' },
    { kind: 'timeout', seconds: 900, reason: 'The lamps at the hatch burned out before anybody came back.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'Rope is down, lamps are lit. No guards. No patrols. Eggs left lying around. Ants do not leave their eggs. Ever.' }] },
    { id: 'dozer', when: { kind: 'time', at: 16 }, do: [{ kind: 'message', speaker: 'engineer', text: 'There is a cave-in just east of you. My Dozer can open it. It leads nowhere we need to go today, but I like to know a second way out.' }, { kind: 'reveal', x: 26, y: 81, radius: 4.5, seconds: 12 }, { kind: 'ping', x: 28.5, y: 81.5 }] },
    { id: 'tap', when: { kind: 'time', at: 70 }, do: [{ kind: 'message', speaker: 'unknown', text: 'tap. tap tap. tap.' }] },
    { id: 'first', when: { kind: 'rescued', tag: 'prisoners' }, do: [{ kind: 'message', speaker: 'field', text: 'Cut them loose, gently. He keeps saying the same thing: do not look at the pale ones, they are only lying down.', tone: 'success' }] },
    { id: 'moved', when: { kind: 'awake', tag: 'still' }, do: [{ kind: 'message', speaker: 'scout', text: 'That one was dead. I stepped over it. It was DEAD.', tone: 'warning' }] },
    { id: 'all', when: { kind: 'objective', id: 'prisoners', delay: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'All eight. Good. One more look, into that hall, and then I want you all up here for breakfast.' }, { kind: 'reveal', x: 86, y: 19, radius: 5, seconds: 14 }, { kind: 'ping', x: 86, y: 19 }] },
    {
      id: 'seen', when: { kind: 'objective', id: 'deep', delay: 0 },
      do: [
        { kind: 'reveal', x: 86, y: 19, radius: 14, seconds: 6 },
        { kind: 'message', speaker: 'field', text: 'It goes all the way down. It is growing. It is growing on THEM. Nobody moves until we have this on paper.', tone: 'warning' },
      ],
    },
    { id: 'pencil', when: { kind: 'objective', id: 'deep', delay: 9 }, do: [{ kind: 'message', speaker: 'scout', text: 'Drawing as fast as I can. Did that one have its legs like that before?' }] },
    { id: 'tap-2', when: { kind: 'objective', id: 'deep', delay: 17 }, do: [{ kind: 'message', speaker: 'unknown', text: 'tap.' }] },
    {
      id: 'up', when: { kind: 'objective', id: 'sketch', delay: 0.5 },
      do: [
        { kind: 'wake', tag: 'deep', hunt: true },
        { kind: 'startWave', wave: 'behind' },
        { kind: 'message', speaker: 'command', text: 'They are getting up. All of them. Drop the pencil and RUN. The ceiling will not hold much longer.', tone: 'warning' },
      ],
    },
    { id: 'half', when: { kind: 'objective', id: 'sketch', delay: 9 }, do: [{ kind: 'startWave', wave: 'ahead' }, { kind: 'startWave', wave: 'gallery' }] },
    { id: 'hurry', when: { kind: 'objective', id: 'sketch', delay: 180 }, do: [{ kind: 'message', speaker: 'engineer', text: 'I can hear the beams going. Eighty seconds, no more!', tone: 'warning' }] },
  ],
  parTime: 560,
};
