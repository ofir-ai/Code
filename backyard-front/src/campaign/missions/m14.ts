import type { ConvoyDef, MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

const ROAD = [at(3, 72), at(20, 73), at(42, 70), at(62, 72), at(78, 64), at(86, 54), at(89, 47)];
const relief = (back: number): ConvoyDef => ({ path: [...ROAD.slice(0, -1), at(89 - back * 0.4, 46 + back)], escortRadius: 0, haltRadius: 5 });

/**
 * Two positions, one army. The main base lies in the west, the forward outpost
 * on a rise in the east, and one long road joins them.
 */
export const mission14: MissionDef = {
  id: 14,
  title: 'The Long Siege',
  focus: 'Two fronts',
  briefing: {
    situation:
      'The outpost on the brick terrace is the last stop before the main nest, and the colony wants it gone. A relief column is on the way. It needs nine minutes. The outpost has soldiers for about four.',
    orders: [
      'Keep the main base producing: train eighteen combat units.',
      'Hold the outpost until the relief column arrives.',
      'Let at least two relief tanks reach the outpost.',
    ],
    advice: [
      'Set the Barracks rally point at the outpost, and recruits march there by themselves.',
      'The base is attacked as well. Two or three guns at home are cheaper than running back.',
      'The two Haulers at the outpost can repair the walls and add guns of their own.',
      'Tunnelers dig under our lines. When the soil starts to move, you have a few seconds: bring soldiers, and shoot or shovel the hole shut.',
      'The Sticker-Layer glues ants to the road. The Pop-Up Bot goes off in the middle of the crowd that makes. They like each other.',
    ],
  },
  debrief:
    'Relief arrived with three tanks and a cake. The outpost dealt with the cake first. From the terrace you can see the nest gate, and for once it looks nervous.',
  map: {
    width: 118,
    height: 86,
    seed: 144,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 16, y: 38, r: 13, rough: 1.8 },
      { surface: 'patio', shape: 'rect', x: 82, y: 30, w: 20, h: 18, rough: 0 },
      { surface: 'dirt', shape: 'path', points: [at(26, 40), at(42, 42), at(58, 36), at(72, 38), at(83, 40)], width: 4.5 },
      { surface: 'dirt', shape: 'path', points: ROAD, width: 4.5 },
      { surface: 'dirt', shape: 'path', points: [at(92, 30), at(94, 18), at(90, 6)], width: 3.6 },
      { surface: 'dirt', shape: 'path', points: [at(102, 40), at(110, 42), at(116, 40)], width: 3.6 },
      { surface: 'mud', shape: 'circle', x: 50, y: 54, r: 6, rough: 1.6 },
      { surface: 'tallgrass', shape: 'circle', x: 62, y: 22, r: 8, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 34, y: 60, r: 5, rough: 1.6 },
      { surface: 'moss', shape: 'circle', x: 106, y: 74, r: 8, rough: 1.6 },
    ],
    hills: [
      { x: 92, y: 39, r: 17, height: 1.4, plateau: 0.66 },
      { x: 16, y: 38, r: 15, height: 0.4, plateau: 0.6 },
      { x: 42, y: 12, r: 11, height: 1.2 },
      { x: 104, y: 74, r: 10, height: 0.9 },
    ],
    hoses: [{ points: [at(40, 86), at(42, 78), at(52, 80), at(56, 86)], color: 'yellow' }],
    props: [
      // Brick parapet around the outpost, open north, east and south-west.
      ...props('brick', [[84, 31.5, 0], [100, 31.5, 0], [83, 34.5, 1.57], [101.5, 35, 1.57], [101.5, 46, 1.57], [97, 48, 0], [100, 48, 0]]),
      ...props('toyBlock', [[88, 29.5, 0.2], [97, 30, 0.5], [104, 37, 0.1], [104, 44, 0.6]]),
      prop('wateringCan', 66, 52, { rot: 0.7 }),
      prop('bowl', 40, 28, { variant: 2 }),
      prop('stump', 60, 8),
      prop('boot', 28, 10, { rot: 0.3 }),
      ...wall('log', 50, 18, 56, 28, 1.6, 7),
      ...wall('log', 70, 46, 76, 54, 1.6, 6),
      ...props('rock', [[32, 32], [46, 34], [66, 30], [78, 24], [112, 28], [110, 54], [30, 50], [8, 60]]),
      ...props('pebble', [[38, 46], [56, 42], [74, 34], [98, 22], [88, 14], [60, 64], [84, 72]]),
      ...props('pinecone', [[20, 14], [52, 62], [96, 60]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 141, 2, 2, 78, 82, 96),
      ...strew(['clover', 'grassTuft', 'leaf', 'petal'], 142, 82, 50, 34, 34, 26),
      ...strew(['clover', 'grassTuft'], 143, 82, 2, 34, 26, 22),
    ],
  },
  rules: {
    buildings: ['depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'buggy', 'halftrack', 'helicopter', 'mortar', 'stickerLayer', 'popbot'],
    upgrades: ['mast', 'gearworks', 'arcCoil', 'skyZapper'],
    support: ['airmail', 'flare'],
    unitCap: 60,
    lighting: 'dusk',
  },
  start: {
    plastic: 500,
    power: 60,
    camera: at(18, 38),
    units: [
      { unit: 'worker', x: 17, y: 43, count: 5 },
      { unit: 'trooper', x: 23, y: 36, count: 4, tag: 'home' },
      { unit: 'trooper', x: 87, y: 34, count: 6, tag: 'forward' },
      { unit: 'lobber', x: 89, y: 37, count: 2, tag: 'forward' },
      { unit: 'medic', x: 96, y: 37, tag: 'forward' },
      { unit: 'worker', x: 92, y: 43, count: 2, tag: 'forward' },
      { unit: 'stickerLayer', x: 90, y: 45, tag: 'forward' },
      { unit: 'popbot', x: 98, y: 37, count: 2, tag: 'forward' },
    ],
    buildings: [
      { building: 'hq', tx: 12, ty: 36, upgrades: ['annex'] },
      { building: 'barracks', tx: 20, ty: 40, upgrades: ['locker'] },
      { building: 'power', tx: 14, ty: 31 },
      { building: 'outpost', tx: 91, ty: 37, faction: 'player', tag: 'outpost' },
      { building: 'gunnest', tx: 92, ty: 32, faction: 'player' },
      { building: 'gunnest', tx: 98, ty: 40, faction: 'player' },
    ],
    nodes: [
      { node: 'toyTruck', x: 19, y: 46, amount: 2400 },
      { node: 'toyRobot', x: 7, y: 41, amount: 1700 },
      { node: 'batteryPack', x: 11, y: 47, amount: 300 },
      { node: 'toyCastle', x: 36, y: 37, amount: 3000 },
      { node: 'toyRobot', x: 86, y: 43, amount: 700 },
      { node: 'crumbs', x: 70, y: 12, amount: 300 },
    ],
  },
  zones: [{ id: 'terrace', label: 'Outpost', x: 92.5, y: 38.5, radius: 10 }],
  ants: {
    waves: [
      { id: 'n1', label: 'Attack on the outpost, north', at: 100, warning: 25, from: at(90, 5), units: { antSoldier: 6 }, via: [at(94, 20)], target: { tag: 'outpost' } },
      { id: 'h1', label: 'Raid on the main base', at: 160, warning: 25, from: at(42, 4), units: { antSoldier: 6, antSpitter: 1 }, via: [at(32, 22)], target: 'hq' },
      { id: 'e1', label: 'Attack on the outpost, east', at: 200, warning: 25, from: at(114, 41), units: { antSoldier: 8, antSpitter: 2 }, target: { tag: 'outpost' } },
      { id: 'n2', label: 'Attack on the outpost, north', at: 275, warning: 25, from: at(90, 5), units: { antSoldier: 9, antSpitter: 3 }, via: [at(94, 20)], target: { tag: 'outpost' } },
      { id: 'dig-1', label: 'Tunneler near the outpost', at: 240, warning: 20, from: at(90, 5), units: { antTunneler: 1, antSoldier: 6 }, target: { tag: 'outpost' }, tunnel: { dig: at(96, 17), exits: [at(85, 46), at(88, 35)] } },
      { id: 'h2', label: 'Tunneler near the main base', at: 320, warning: 25, from: at(4, 8), units: { antTunneler: 1, antSoldier: 5, antSpitter: 1 }, target: 'hq', tunnel: { dig: at(12, 18), exits: [at(26, 45), at(9, 52)] } },
      { id: 'wings', label: 'Raiders after the Haulers', at: 395, warning: 25, from: at(50, 4), units: { antWinged: 7 }, target: 'gatherers' },
      { id: 'e2', label: 'Crushers at the outpost', at: 365, warning: 25, major: true, from: at(114, 41), units: { antSoldier: 9, antSpitter: 2, antMajor: 2 }, target: { tag: 'outpost' } },
      { id: 'n3', label: 'Attack on the outpost, north', at: 440, warning: 25, from: at(90, 5), units: { antSoldier: 12, antSpitter: 4 }, via: [at(94, 20)], target: { tag: 'outpost' } },
      { id: 'h3', label: 'Raid on the main base', at: 465, warning: 25, from: at(42, 4), units: { antSoldier: 9, antSpitter: 3 }, via: [at(32, 22)], target: 'hq' },
      { id: 'dig-2', label: 'Tunneler near the outpost', at: 480, warning: 20, from: at(114, 41), units: { antTunneler: 1, antSoldier: 6 }, target: { tag: 'outpost' }, tunnel: { dig: at(111, 30), exits: [at(88, 35), at(85, 46)] } },
      { id: 'e3', label: 'Final assault on the outpost', at: 515, warning: 30, major: true, from: at(114, 41), units: { antSoldier: 13, antSpitter: 4, antMajor: 2 }, target: { tag: 'outpost' } },
    ],
  },
  objectives: [
    { id: 'train', kind: 'train', unit: 'combat', count: 18, text: 'Train eighteen combat units', hint: 'Keep the queue full and send recruits up the road.' },
    { id: 'hold', kind: 'survive', seconds: 540, text: 'Hold the outpost for nine minutes', hint: 'Attacks come from the north path and the east road.', markers: [at(96, 34)] },
    { id: 'relief', kind: 'escort', tag: 'relief', count: 2, text: 'Let two relief tanks reach the outpost', after: ['hold'], hint: 'They come in along the southern road.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The main base fell. An outpost without a base is a picnic.' },
    { kind: 'buildingLost', tag: 'outpost', reason: 'The outpost was overrun before relief could arrive.' },
    { kind: 'tagLost', tag: 'relief', minAlive: 2, reason: 'The relief column was destroyed on the road.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'field', text: 'Mold, outpost. Nice view up here. I can see the nest, the nest can see me, and one of us is outnumbered. Send people.' }] },
    { id: 'two', when: { kind: 'time', at: 15 }, do: [{ kind: 'ping', x: 92, y: 39 }, { kind: 'message', speaker: 'command', text: 'Two fronts. Build in the west, fight in the east, and do not let either one wait for the other.' }] },
    { id: 'home-raid', when: { kind: 'time', at: 136 }, do: [{ kind: 'message', speaker: 'scout', text: 'They are going around the outpost. Seven ants heading for the main base from the north.', tone: 'warning' }] },
    { id: 'digging', when: { kind: 'time', at: 222 }, do: [{ kind: 'message', speaker: 'scout', text: 'One of them carries a shovel. That is a Tunneler. If it gets underground, watch for moving soil behind our guns. Shoot it first if you can.', tone: 'warning' }] },
    { id: 'dig-home', when: { kind: 'time', at: 298 }, do: [{ kind: 'message', speaker: 'engineer', text: 'My tea is shaking. Something is digging towards the main base. A Toy Dozer can fill the hole in no time.', tone: 'warning' }] },
    { id: 'flyers', when: { kind: 'time', at: 372 }, do: [{ kind: 'message', speaker: 'scout', text: 'Seven raiders in the air, heading for the Haulers in the west. A Half-Track or a Sky Zapper would be lovely right now.', tone: 'warning' }] },
    { id: 'halfway', when: { kind: 'time', at: 270 }, do: [{ kind: 'grant', plastic: 150 }, { kind: 'message', speaker: 'field', text: 'Halfway there and still standing. I found spare plastic under the floor. Yours now.' }] },
    { id: 'big', when: { kind: 'time', at: 486 }, do: [{ kind: 'message', speaker: 'scout', text: 'This is the big one. East road, everything they have left. Relief is nearly here.', tone: 'warning' }, { kind: 'ping', x: 112, y: 41, tone: 'warning' }] },
    {
      id: 'relief', when: { kind: 'objective', id: 'hold', delay: 1 },
      do: [
        {
          kind: 'spawnUnits',
          units: [
            { unit: 'tank', x: 12, y: 72, faction: 'ally', tag: 'relief', facing: 0, convoy: relief(0) },
            { unit: 'tank', x: 8, y: 72, faction: 'ally', tag: 'relief', facing: 0, convoy: relief(3) },
            { unit: 'tank', x: 4, y: 72, faction: 'ally', tag: 'relief', facing: 0, convoy: relief(6) },
          ],
        },
        { kind: 'reveal', x: 60, y: 71, radius: 9, seconds: 45 },
        { kind: 'ping', x: 10, y: 72 },
        { kind: 'message', speaker: 'command', text: 'Relief column on the southern road, three tanks, singing. Hold a little longer.', tone: 'success' },
      ],
    },
  ],
  tips: [
    { id: 'rally', text: 'Select the Barracks and right-click the outpost on the minimap: recruits will march there on their own.', keys: ['Right Click'], when: { kind: 'time', at: 20 }, until: { kind: 'uiEvent', event: 'rallySet' } },
    { id: 'pads', text: 'Select the Sticker-Layer at the outpost, press T and click the road: ants get stuck there, right in front of your guns.', keys: ['T'], when: { kind: 'time', at: 45 }, until: { kind: 'seconds', seconds: 18 } },
    { id: 'space', text: 'Space jumps to the last alert, Home returns to the Command Post.', keys: ['Space', 'Home'], when: { kind: 'time', at: 90 }, until: { kind: 'seconds', seconds: 12 } },
  ],
  parTime: 660,
};
