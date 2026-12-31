import type { ConvoyDef, MissionDef, TriggerDef, UnitSpawn } from '../../shared/mission';
import { anthill, at, prop, props, raids, strew, tan, wall } from './kit';

/** From the compost gate down the garden path and out under the fence. */
const ROAD = [at(4, 14), at(18, 14), at(32, 20), at(44, 30), at(60, 32), at(76, 28), at(90, 34), at(104, 44), at(125, 46)];
const drive: ConvoyDef = { path: ROAD.slice(1), escortRadius: 0, haltRadius: 0 };

const HILL = anthill(96, 6, [[78, 12], [110, 16]], 6);

/** One column: trucks nose to tail, and whoever walks beside them. */
const column = (id: number, time: number, trucks: number, escort: [UnitSpawn['unit'], number][], text: string): TriggerDef => ({
  id: `column-${id}`,
  when: { kind: 'time', at: time },
  do: [
    { kind: 'spawnUnits', units: [
      ...escort.map(([unit, count], k): UnitSpawn => ({ unit, count, x: 9 + k * 1.5, y: 14, faction: 'tan', march: ROAD.slice(1) })),
      ...Array.from({ length: trucks }, (_, i): UnitSpawn => ({ unit: 'truck', x: 6 - (i % 2) * 2.6, y: 12.6 + Math.floor(i / 2) * 2.8 + (i % 2) * 0.6, faction: 'tan', tag: 'cargo', convoy: drive })),
    ] },
    { kind: 'ping', x: 6, y: 14, tone: 'warning' },
    { kind: 'message', speaker: 'scout', text, tone: 'warning' },
  ],
});

/**
 * The garden path. Colonel Umber is moving house, and everything he took out
 * of the toy box is on those trucks. None of it may leave the yard.
 */
export const mission41: MissionDef = {
  id: 41,
  title: 'Moving Day',
  focus: 'Ambush',
  briefing: {
    situation:
      'The lines are thin, the springs are tired, and Colonel Umber is packing. Ten trucks will come down the garden path today, with our batteries, our spare arms and the good instructions, and out under the fence into the yard next door. If that happens, we will be fighting this war again next summer, against the neighbours.',
    orders: [
      'Stop the trucks on the garden path.',
      'Destroy at least eight of the ten. Three that get away are too many.',
    ],
    advice: [
      'The trucks stop for nothing and nobody. Block the way with mines, bunkers and people.',
      'Sweepers lay mines with Z. A column drives over them exactly once.',
      'Every column has more company than the last one. Use the minutes in between.',
    ],
  },
  debrief:
    'The path is covered with batteries, small arms and page four of the instructions. Two hundred and six ants have offered to help tidy up. Colonel Umber\'s own suitcase was on the last truck. It contained a toy box lid, drawn in crayon, life size.',
  map: {
    width: 128,
    height: 76,
    seed: 141,
    base: 'lawn',
    backdrop: 'fence',
    patches: [
      { surface: 'patio', shape: 'path', points: ROAD, width: 6, rough: 0.4 },
      { surface: 'dirt', shape: 'circle', x: 56, y: 62, r: 12, rough: 2 },
      { surface: 'dirt', shape: 'path', points: [at(56, 52), at(58, 42), at(60, 34)], width: 4 },
      { surface: 'mulch', shape: 'circle', x: 14, y: 34, r: 9, rough: 1.8 },
      { surface: 'mulch', shape: 'circle', x: 74, y: 8, r: 8, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 38, y: 8, r: 7, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 88, y: 48, r: 7, rough: 2 },
      { surface: 'mud', shape: 'circle', x: 34, y: 40, r: 5, rough: 1.6 },
    ],
    hills: [{ x: 56, y: 62, r: 14, height: 0.5, plateau: 0.6 }, { x: 74, y: 40, r: 8, height: 1.2, plateau: 0.4 }, { x: 46, y: 20, r: 8, height: 1.1 }],
    hoses: [{ points: [at(20, 76), at(24, 66), at(20, 58), at(28, 52)], color: 'green' }],
    props: [
      // The hedge row north of the path leaves two narrow places.
      ...wall('planterBox', 52, 25, 68, 23, 3, 8),
      ...wall('fence', 122, 34, 122, 41, 1, 7), ...wall('fence', 122, 51, 122, 74, 1, 8), ...wall('fence', 122, 2, 122, 33, 1, 8),
      prop('stump', 30, 28), prop('stump', 84, 40),
      prop('gnome', 70, 36, { variant: 2 }),
      prop('flowerpot', 24, 6, { variant: 0 }), prop('flowerpotTipped', 98, 30, { rot: 0.3 }), prop('flowerpotSmall', 48, 38, { variant: 1 }),
      prop('wateringCan', 88, 20, { rot: 0.5 }),
      prop('bucket', 110, 58, { variant: 2 }), prop('ball', 38, 58, { variant: 0 }),
      prop('boot', 96, 62, { rot: 0.4 }),
      ...wall('log', 26, 48, 34, 50, 1.6, 8),
      ...props('rock', [[12, 24], [52, 40], [68, 42], [80, 20], [112, 34], [104, 54], [74, 58], [8, 48]]),
      ...props('brick', [[40, 36, 0.8], [92, 42, 0.5], [114, 52, 0.1]]),
      ...props('pebble', [[26, 24], [58, 38], [82, 34], [96, 50], [46, 50], [66, 50]]),
      ...props('mushroom', [[10, 30], [18, 38], [70, 4], [78, 6]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 411, 2, 34, 118, 40, 110),
      ...strew(['clover', 'daisy', 'grassTuft', 'petal'], 412, 2, 2, 118, 9, 50),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'scrapHauler', 'dozer', 'tank', 'buggy', 'halftrack', 'mortar', 'helicopter', 'stickerLayer', 'popbot', 'sprue', 'dash', 'mold'],
    upgrades: ['annex', 'mast', 'locker', 'gearworks', 'arcCoil'],
    support: ['airmail', 'flare'],
    unitCap: 70,
    lighting: 'overcast',
  },
  start: {
    plastic: 900,
    power: 150,
    camera: at(58, 52),
    units: [
      { unit: 'worker', x: 56, y: 69, count: 8 },
      { unit: 'trooper', x: 58, y: 50, count: 8 },
      { unit: 'rocketeer', x: 61, y: 51, count: 3 },
      { unit: 'gunner', x: 54, y: 50, count: 2 },
      { unit: 'sweeper', x: 62, y: 54, count: 2 },
      { unit: 'medic', x: 56, y: 53, count: 2 },
      tan('trooper', 114, 44, 3, 6),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 54, ty: 60 },
      { building: 'barracks', tx: 47, ty: 58, upgrades: ['locker'] },
      { building: 'power', tx: 61, ty: 65 },
      { building: 'gunnest', tx: 56, ty: 40 },
      { building: 'tower', tx: 112, ty: 40, faction: 'tan' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyTruck', x: 48, y: 68, amount: 2800 },
      { node: 'toyRobot', x: 65, y: 60, amount: 2800 },
      { node: 'batteryPack', x: 64, y: 71, amount: 1500 },
      { node: 'toyCastle', x: 78, y: 68, amount: 2800 },
      { node: 'toyCastle', x: 32, y: 64, amount: 2400 },
      ...HILL.nodes,
    ],
  },
  zones: [{ id: 'fence', label: 'Gap in the fence', x: 118, y: 46, radius: 4 }],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'cargo', kind: 'destroy', tag: 'cargo', count: 8, text: 'Destroy eight of the ten trucks', hint: 'They come from the north-west and leave through the gap in the eastern fence.', markers: [at(60, 32)] },
    { id: 'staff', kind: 'destroy', tag: 'staff', count: 1, optional: true, text: 'Catch the staff car', hint: 'Colonel Umber\'s own buggy drives with the third column.' },
  ],
  fail: [
    { kind: 'escaped', tag: 'cargo', count: 3, reason: 'Three trucks are through the fence. The neighbours\' lawn is turning tan.' },
    { kind: 'noHq', finished: true, reason: 'The Command Post is gone, and nobody is left to stop the trucks.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'He is moving out, and he has packed our things. First column in about two minutes. I would like a hole in that path, please, and a second one behind it.' }] },
    { id: 'umber', when: { kind: 'time', at: 40 }, do: [{ kind: 'message', speaker: 'rival', text: 'I am not running, Resin. I am relocating. Stand aside and nobody gets a tyre over the foot.', tone: 'warning' }] },
    column(1, 125, 2, [['trooper', 5]], 'Two trucks at the compost gate! Five rifles walking in front.'),
    column(2, 270, 2, [['trooper', 6], ['gunner', 2], ['rocketeer', 1]], 'Second column. Two trucks, and they have learned something: machine guns in front.'),
    column(3, 420, 3, [['trooper', 6], ['gunner', 2], ['tank', 2], ['medic', 1]], 'Three trucks, two tanks, and a buggy with a little flag on it. That is his own car!'),
    { id: 'staff-car', when: { kind: 'time', at: 424 }, do: [{ kind: 'spawnUnits', units: [{ unit: 'buggy', x: 4, y: 16, faction: 'tan', tag: 'staff', convoy: drive }] }] },
    column(4, 580, 3, [['trooper', 8], ['gunner', 3], ['rocketeer', 2], ['tank', 2]], 'That is the last of them. Three trucks and everybody he has left. Nothing gets past the gnome!'),
    ...raids('flank', [205, 355, 505], (i) => [{ units: [['trooper', 4 + i * 2], ['rocketeer', i]], path: [at(4, 60), at(24, 44), at(44, 52), at(54, 58)], text: i === 0 ? 'Tan squad from the west, not on the path. They want us to look the other way.' : undefined }]),
  ],
  tips: [
    { id: 'mine', text: 'Select the Sweepers, press Z and click on the path. Nobody on the other side sees a buried mine.', keys: ['Z'], when: { kind: 'time', at: 10 }, until: { kind: 'seconds', seconds: 18 } },
  ],
  parTime: 700,
};
