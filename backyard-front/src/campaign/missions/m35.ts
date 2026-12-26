import type { MissionDef, TriggerDef } from '../../shared/mission';
import { anthill, at, beat, mines, prop, props, strew, tan, wall } from './kit';

const HILL = anthill(53, 53, [[38, 52], [70, 53]], 5);

/** The longer it takes, the more people come to see what the noise is about. */
const hunters = [270, 350, 420, 490, 560, 630].map((time, i): TriggerDef => ({
  id: `hunt-${i + 1}`,
  when: { kind: 'time', at: time },
  do: [
    { kind: 'spawnUnits', units: [
      { unit: 'trooper', x: 4, y: 30, count: 3 + i * 2, faction: 'tan', march: [at(12, 48), at(34, 40), at(58, 30), at(80, 24)] },
      { unit: 'gunner', x: 4, y: 32, count: 1 + i, faction: 'tan', march: [at(12, 48), at(34, 40), at(58, 30), at(80, 24)] },
    ] },
    { kind: 'ping', x: 5, y: 31, tone: 'warning' },
    ...(i === 0 ? [{ kind: 'message' as const, speaker: 'scout' as const, text: 'They have counted the prisoners. A search party just came in behind us. Keep moving.', tone: 'warning' as const }] : []),
  ],
}));

/**
 * Three heroes and a handful of volunteers walk into the Tan camp to fetch
 * the crew of the lost convoy out of a shoebox. No base, no second try.
 */
export const mission35: MissionDef = {
  id: 35,
  title: 'The Shoebox',
  focus: 'Rescue raid',
  briefing: {
    situation:
      'Eleven of ours did not come back from the clothesline. Dash has found them: four behind the flowerpots, and seven in a shoebox at the back of the Tan camp, size nine, with air holes. Sprue, Dash and Mold are going in to get them. There is no base, no reinforcement, and officially no mission.',
    orders: [
      'Free the four Rattlers behind the flowerpots.',
      'Break into the shoebox and free everybody inside.',
      'Take at least eight of them back out through the hole in the hedge where you came in.',
    ],
    advice: [
      'Heroes recover when nobody shoots at them. Strike, step back, strike again.',
      'Dash sees mines and hits from far away. Lieutenant Mold opens bunkers.',
      'The freed soldiers fight at once. Do not leave them standing at the back.',
    ],
  },
  debrief:
    'Everybody is home. The shoebox has been folded flat and is now the roof of the kitchen. Colonel Umber has sent a complaint about the noise. Colonel Resin has sent the shoe.',
  map: {
    width: 104,
    height: 64,
    seed: 135,
    base: 'lawn',
    backdrop: 'hedge',
    patches: [
      { surface: 'mulch', shape: 'rect', x: 20, y: 0, w: 26, h: 18, rough: 1 },
      { surface: 'dirt', shape: 'path', points: [at(8, 56), at(14, 46), at(34, 40), at(58, 30), at(76, 25)], width: 4.4 },
      { surface: 'dirt', shape: 'circle', x: 80, y: 24, r: 15, rough: 2 },
      { surface: 'dirt', shape: 'path', points: [at(82, 34), at(90, 46), at(84, 58)], width: 4 },
      { surface: 'tallgrass', shape: 'circle', x: 30, y: 52, r: 6, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 48, y: 22, r: 6, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 74, y: 46, r: 6, rough: 2 },
      { surface: 'mud', shape: 'circle', x: 58, y: 44, r: 4, rough: 1.2 },
    ],
    hills: [{ x: 48, y: 22, r: 9, height: 1.2, plateau: 0.4 }, { x: 74, y: 46, r: 8, height: 0.9 }],
    hoses: [{ points: [at(16, 26), at(22, 30), at(20, 35), at(26, 37)], color: 'blue' }],
    props: [
      // The shoebox: four walls, one lid leaning next to it, one way in.
      ...wall('crate', 80, 8, 98, 8, 1.6, 9),
      ...wall('crate', 98, 9, 98, 22, 1.6, 7),
      ...wall('crate', 80, 9, 80, 15, 1.6, 6),
      ...wall('crate', 87, 22, 97, 22, 1.6, 5),
      prop('boot', 72, 8, { rot: 1.4 }),
      ...props('flowerpotSmall', [[24, 20], [29, 21], [40, 16], [44, 19]]),
      prop('flowerpot', 34, 21, { variant: 2 }),
      prop('flowerpotTipped', 50, 12, { rot: 0.4 }),
      prop('stump', 44, 46), prop('stump', 64, 18),
      prop('wateringCan', 66, 56, { rot: 0.3 }),
      prop('gnome', 88, 40, { variant: 1 }),
      prop('ball', 14, 12, { variant: 2 }),
      ...wall('log', 62, 36, 69, 40, 1.6, 8),
      ...props('rock', [[22, 42], [40, 34], [54, 36], [70, 30], [82, 50], [94, 34], [36, 58], [6, 40]]),
      ...props('brick', [[48, 38, 0.4], [66, 24, 1.2], [90, 28, 0.1]]),
      ...props('mushroom', [[26, 4], [32, 7], [42, 4], [100, 40]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf', 'twig'], 351, 2, 2, 100, 60, 130),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'dusk', visionScale: 0.85 },
  start: {
    plastic: 0,
    power: 0,
    camera: at(12, 54),
    units: [
      { unit: 'sprue', x: 10, y: 55, tag: 'hero' }, { unit: 'dash', x: 12.5, y: 53.5, tag: 'hero' }, { unit: 'mold', x: 9, y: 58, tag: 'hero' },
      { unit: 'trooper', x: 7, y: 54, count: 4 }, { unit: 'medic', x: 6, y: 57, count: 2 },
      // Behind the flowerpots.
      { unit: 'gunner', x: 33, y: 9, count: 4, stranded: true, tag: 'crew' },
      tan('trooper', 34, 14, 4, 5, { facing: 1.6 }), tan('gunner', 27, 13, 1, 4, { facing: 1.6 }),
      beat('trooper', 3, [24, 40], [42, 38], [44, 28], [28, 30]),
      // On the way.
      tan('trooper', 55, 32, 4, 6), tan('rocketeer', 58, 29, 1, 5), tan('medic', 60, 31, 1, 4),
      beat('trooper', 3, [66, 34], [78, 40], [92, 44], [78, 36]),
      // The camp.
      tan('trooper', 74, 26, 6, 5), tan('gunner', 77, 22, 3, 5), tan('marksman', 84, 28, 2, 4), tan('medic', 80, 29, 1, 4), tan('thumper', 90, 30, 1, 4),
      // In the box.
      { unit: 'trooper', x: 90, y: 13, count: 4, stranded: true, tag: 'crew' },
      { unit: 'rocketeer', x: 94, y: 17, count: 2, stranded: true, tag: 'crew' },
      { unit: 'medic', x: 94, y: 12, stranded: true, tag: 'crew' },
      tan('trooper', 85, 15, 4, 4), tan('rocketeer', 86, 19, 1, 4),
      ...HILL.units,
    ],
    buildings: [
      { building: 'bunker', tx: 73, ty: 20, faction: 'tan' },
      { building: 'gunnest', tx: 79, ty: 31, faction: 'tan' },
      { building: 'gunnest', tx: 25, ty: 10, faction: 'tan' },
      { building: 'tower', tx: 70, ty: 26, faction: 'tan', tag: 'flag' },
      { building: 'barracks', tx: 90, ty: 24, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [...HILL.nodes],
    mines: mines([63, 27], [64.5, 30], [66, 33], [68, 22], [30, 25], [36, 25]),
  },
  zones: [{ id: 'hole', label: 'Hole in the hedge', x: 6, y: 57, radius: 4.5 }],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'crew', kind: 'rescue', tag: 'crew', count: 11, text: 'Free the prisoners', hint: 'Walk right up to them. Four behind the flowerpots in the north-west, seven in the shoebox in the north-east.', markers: [at(33, 9), at(91, 14)] },
    { id: 'out', kind: 'reach', zone: 'hole', tag: 'crew', count: 8, text: 'Bring eight of them to the hole in the hedge', after: ['crew'], hint: 'South-west corner, where you came in. The search parties come from there, too.' },
    { id: 'flag', kind: 'destroy', tag: 'flag', count: 1, optional: true, text: 'Take the camp flag along', hint: 'It hangs on the tower in front of the camp.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'hero', minAlive: 2, reason: 'Two of the three heroes are in the shoebox now.' },
    { kind: 'tagLost', tag: 'crew', minAlive: 8, reason: 'Too many of the prisoners never saw the hedge.' },
    { kind: 'noUnits', reason: 'Nobody came back through the hedge.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Sprue, Dash, Mold. Four volunteers and two Patchers. If anybody asks, we are picking mushrooms.' }] },
    { id: 'where', when: { kind: 'time', at: 14 }, do: [{ kind: 'reveal', x: 33, y: 10, radius: 5, seconds: 10 }, { kind: 'ping', x: 33, y: 9 }, { kind: 'message', speaker: 'scout', text: 'First lot is behind the flowerpots, straight north. A patrol walks past every half minute. Let it pass or let it regret it.' }] },
    { id: 'first', when: { kind: 'rescued', tag: 'crew' }, do: [{ kind: 'message', speaker: 'field', text: 'There you are! Rattlers, pick up your things. The others are in a shoebox, and we are going to need a lot of noise.', tone: 'success' }, { kind: 'reveal', x: 90, y: 14, radius: 6, seconds: 12 }, { kind: 'ping', x: 91, y: 14 }] },
    { id: 'umber', when: { kind: 'time', at: 120 }, do: [{ kind: 'message', speaker: 'rival', text: 'Somebody is shooting in my camp, and it is nobody I gave a rifle to.', tone: 'warning' }] },
    { id: 'all', when: { kind: 'objective', id: 'crew', delay: 1 }, do: [{ kind: 'spawnUnits', units: [{ unit: 'trooper', x: 60, y: 3, count: 7, faction: 'tan', march: [at(64, 26), at(50, 34), at(30, 41)] }, { unit: 'gunner', x: 62, y: 3, count: 2, faction: 'tan', march: [at(64, 26), at(50, 34), at(30, 41)] }] }, { kind: 'message', speaker: 'scout', text: 'That is all eleven! Now back the way we came, all the way to the hedge. They are coming down from the north to stand in it.', tone: 'warning' }, { kind: 'ping', x: 6, y: 57 }] },
    ...hunters,
  ],
  tips: [
    { id: 'heroes', text: 'Heroes recover by themselves when they have not been hit for a while. Step back, wait, go again.', when: { kind: 'time', at: 8 }, until: { kind: 'seconds', seconds: 16 } },
  ],
  parTime: 420,
};
