import { ARMIES, BUILDING_DEFS, PLAYER_BUILD_MENU, SUPPORTS, UPGRADES } from '../../shared/catalog';
import { atan2 } from '../../shared/dmath';
import type { BuildingSpawn, CommanderDef, MissionDef, NodeSpawn, RivalDef, UnitSpawn } from '../../shared/mission';
import type { PropDef } from '../../shared/terrain';
import type { PlayerBuildingType, PlayerUnitType, RivalId, UpgradeId, Vec2 } from '../../shared/types';
import { anthill, at, prop, props, strew, wall } from '../missions/kit';
import { ROSTER } from './index';

/**
 * The one stage outside both campaigns. Four armies sit in the four corners of
 * one yard, everybody fights everybody, and the big parts box has fallen over
 * on our side of it.
 */

export const MILLION = 1_000_000;

const WIDTH = 124;
const HEIGHT = 108;

type Mix = Partial<Record<PlayerUnitType, number>>;

/** What makes one of the three armies different from the other two. */
interface Camp {
  army: RivalId;
  /** Which corner it has. Everything below is written for the north-west one. */
  east: boolean;
  south: boolean;
  /** Next to what all of them have: more structures, `[type, tx, ty, upgrades]`. */
  works: [PlayerBuildingType, number, number, UpgradeId[]?][];
  men: [PlayerUnitType, number][];
  plastic: number;
  /** What it goes on training. */
  mix: Mix;
}

/** Every army has these: a finished base with two gates, one to each neighbour. */
const BASE: Camp['works'] = [
  ['hq', 17, 17, ['annex', 'mast']],
  ['barracks', 26, 12, ['locker']],
  ['barracks', 12, 26, ['locker']],
  ['barracks', 19, 25, ['locker']],
  ['workshop', 26, 4, ['gearworks']],
  ['workshop', 4, 27, ['gearworks']],
  ['power', 18, 8],
  ['power', 8, 18],
  ['gunnest', 34, 12],
  ['gunnest', 34, 25],
  ['gunnest', 12, 32],
  ['gunnest', 25, 32],
];

const PILES: NodeSpawn[] = [
  { node: 'toyCastle', x: 12, y: 12.5, amount: 9000 },
  { node: 'toyRobot', x: 22.5, y: 10.8, amount: 6000 },
  { node: 'toyTruck', x: 10.5, y: 23, amount: 6000 },
  { node: 'batteryPack', x: 13.5, y: 5.5, amount: 5000 },
];

const CAMPS: Camp[] = [
  {
    // The sandbox. Tin and wheels.
    army: 'tan', east: false, south: false, plastic: 9000,
    works: [['bunker', 31, 18], ['bunker', 18, 31], ['tower', 31, 30]],
    men: [['trooper', 8], ['gunner', 2], ['rocketeer', 2], ['medic', 2], ['tank', 2], ['halftrack', 1]],
    mix: { trooper: 5, gunner: 2, rocketeer: 2, medic: 1, thumper: 0.5, tank: 3, halftrack: 2 },
  },
  {
    // The patio by the paddling pool. Rotors and long barrels.
    army: 'blue', east: true, south: true, plastic: 9000,
    works: [['zapper', 31, 18, ['skyZapper']], ['zapper', 18, 31], ['tower', 31, 30], ['tower', 23, 14]],
    men: [['trooper', 6], ['marksman', 3], ['rocketeer', 2], ['lobber', 1], ['medic', 2], ['helicopter', 2], ['mortar', 1], ['halftrack', 1]],
    mix: { trooper: 5, marksman: 2, rocketeer: 2.5, lobber: 1, medic: 1, helicopter: 2, mortar: 1.5, halftrack: 2, tank: 0.5 },
  },
  {
    // The flower pots. A crowd on foot, with a neighbour on either side and a little more put by for it.
    army: 'red', east: true, south: false, plastic: 13000,
    works: [['bunker', 31, 18], ['gunnest', 18, 31], ['gunnest', 30, 29], ['tower', 23, 14]],
    men: [['trooper', 10], ['gunner', 4], ['lobber', 3], ['rocketeer', 2], ['thumper', 1], ['medic', 2]],
    mix: { trooper: 7, gunner: 3, lobber: 2, thumper: 1.5, rocketeer: 3, sprayer: 1, medic: 1.5, tank: 1 },
  },
];

/** Turns a spot of the north-west corner into the same spot of another one. */
const turned = (c: Pick<Camp, 'east' | 'south'>, x: number, y: number, size = 0): Vec2 => ({ x: c.east ? WIDTH - x - size : x, y: c.south ? HEIGHT - y - size : y });

function pitch(c: Camp): { units: UnitSpawn[]; buildings: BuildingSpawn[]; nodes: NodeSpawn[] } {
  const facing = atan2(c.south ? -1 : 1, c.east ? -1 : 1);
  const men = c.men.map(([unit, count], i): UnitSpawn => ({ unit, count, faction: c.army, ...turned(c, 23.5 + (i % 3) * 2.6, 22.5 + Math.floor(i / 3) * 2.6), facing }));
  return {
    units: [{ unit: 'worker', count: 8, faction: c.army, ...turned(c, 14.5, 15) }, ...men],
    buildings: [...BASE, ...c.works].map(([building, x, y, upgrades]) => {
      const p = turned(c, x, y, BUILDING_DEFS[building].size);
      return { building, tx: p.x, ty: p.y, faction: c.army, ...(upgrades && { upgrades }) };
    }),
    nodes: PILES.map((n) => ({ ...n, ...turned(c, n.x, n.y) })),
  };
}

/** The middle of the Command Post of a camp. */
const post = (army: RivalId): Vec2 => turned(CAMPS.find((c) => c.army === army)!, 19, 19);

const leads = ({ plastic, mix }: Camp): RivalDef => ({ plastic, power: 3000, rules: { unitCap: 70 }, commander: { style: 'full', measured: true, maxSize: 45, mix } satisfies CommanderDef });

/** The parts box on its side, and what rolled out of it. */
const SPILL: PropDef[] = [
  prop('crate', 7.5, 97, { w: 10, h: 7, rot: -0.62, variant: 1 }),
  prop('toyTrain', 9, 84, { rot: 1.25 }),
  prop('blockTower', 5, 88.5, { variant: 1 }),
  ...props('toyBlock', [[12.5, 101.5, 0.3], [5, 78, 0.9], [16, 104, 1.1], [7, 74.5, 0.2]]),
  ...props('marble', [[14, 97.5], [15.5, 99], [11.5, 90.5], [6, 81], [21, 102.5]]),
  ...props('dice', [[10, 79.5, 0.4], [24, 104.5, 0.8], [3.5, 92.5, 0.2]]),
  ...props('domino', [[28, 104, 0.2], [30, 104.6, 0.35], [32, 105, 0.5]]),
  prop('ball', 4, 70, { variant: 1 }),
];

const HILL = anthill(60, 4, [[48, 9], [76, 7]], 6);
const [TAN, BLUE, RED] = CAMPS.map(pitch);

export const millionBattle: MissionDef = {
  id: 201,
  mode: 'million',
  title: 'Million Battle',
  focus: 'Three rival armies, one million plastic, one million power',
  briefing: {
    situation:
      'The big parts box by the fence has tipped over, and it fell on our side: one million plastic, one million power. Everybody in the yard heard it. The Tan army wants its share, and so do two armies we have never met, one blue and one red.',
    orders: [
      'Build whatever you like. You can pay for all of it.',
      'Hold the base. The first attacks come early, and not all from one side.',
      'Knock out the Tan, the Blue and the Red army, in any order.',
    ],
    advice: [
      'An army is out as soon as its last Command Post falls. The rest of its base falls apart by itself.',
      'The three are no friends of each other either. Strike at the one that is busy.',
      'Money cannot buy time. Put many Haulers on one site, and build three Barracks, not one.',
    ],
  },
  debrief:
    'Four armies went into the yard this morning, and one of them is still there. Colonel Resin has had what is left of the million counted twice. The two results differ by fourteen, which is also the number of parts in his pocket. Medals, he says, do not grow on trees.',
  map: {
    width: WIDTH,
    height: HEIGHT,
    seed: 201,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      // Tan: the sandbox.
      { surface: 'sand', shape: 'rect', x: 0, y: 0, w: 39, h: 37, rough: 0 },
      // Red: the flower pots.
      { surface: 'mulch', shape: 'circle', x: 107, y: 17, r: 25, rough: 1.8 },
      { surface: 'stone', shape: 'circle', x: 104, y: 20, r: 11, rough: 1 },
      // Blue: the patio and the pool.
      { surface: 'patio', shape: 'rect', x: 85, y: 71, w: 39, h: 37, rough: 0 },
      { surface: 'water', shape: 'circle', x: 122, y: 106, r: 9, rough: 0 },
      // Green: trodden lawn.
      { surface: 'dirt', shape: 'circle', x: 19, y: 88, r: 14, rough: 2 },
      // Roads: along the edges, and one from every corner to the gnome.
      { surface: 'dirt', shape: 'path', points: [at(21, 74), at(24, 56), at(20, 38)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(33, 88), at(60, 91), at(84, 88)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(40, 20), at(62, 22), at(84, 20)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(103, 40), at(100, 54), at(104, 70)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(30, 80), at(44, 66), at(62, 54), at(80, 42), at(90, 32)], width: 4.4 },
      { surface: 'dirt', shape: 'path', points: [at(40, 38), at(50, 45), at(62, 54), at(74, 63), at(84, 70)], width: 4.4 },
      { surface: 'dirt', shape: 'circle', x: 62, y: 54, r: 9, rough: 1.4 },
      { surface: 'mud', shape: 'circle', x: 41, y: 54, r: 4.4, rough: 1.4 },
      { surface: 'mud', shape: 'circle', x: 83, y: 54, r: 4.4, rough: 1.4 },
      { surface: 'tallgrass', shape: 'circle', x: 8, y: 55, r: 6.5, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 116, y: 54, r: 6.5, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 62, y: 36, r: 5.5, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 62, y: 73, r: 5.5, rough: 2 },
    ],
    hills: [
      { x: 62, y: 54, r: 15, height: 1, plateau: 0.45 },
      { x: 19, y: 88, r: 22, height: 0.5, plateau: 0.7 },
      { x: 106, y: 18, r: 24, height: 0.9, plateau: 0.7 },
      { x: 122, y: 106, r: 11, height: -0.7, plateau: 0.7 },
      { x: 44, y: 28, r: 7, height: 0.7 },
      { x: 80, y: 82, r: 7, height: 0.7 },
    ],
    hoses: [
      { points: [at(52, 108), at(54, 103), at(60, 101), at(68, 103)], color: 'yellow' },
      { points: [at(124, 62), at(119, 63), at(114, 61), at(109, 62)], color: 'green' },
    ],
    props: [
      // In the very middle of everything.
      prop('gnome', 62, 54, { scale: 1.4, variant: 1 }),
      ...props('log', [[50, 56, 0.9], [74, 52, 0.9]]),
      ...props('brick', [[56, 45, 0.4], [68, 63, 0.4], [55.5, 63.5, 2.4], [69, 44.5, 2.4]]),
      // The planks around the sandbox, with a way out to the east and one to the south.
      ...wall('log', 39, 3, 39, 10, 1.6, 7), ...wall('log', 39, 29, 39, 37, 1.6, 8),
      ...wall('log', 3, 37, 10, 37, 1.6, 7), ...wall('log', 29, 37, 38, 37, 1.6, 9),
      prop('bucket', 34.5, 32.5, { variant: 0 }), prop('trowel', 34, 5, { rot: 1.2 }),
      // Red: pots and a low wall of bricks.
      prop('flowerpot', 119, 5, { variant: 0 }), prop('flowerpot', 87, 5, { variant: 1 }), prop('flowerpot', 119, 34, { variant: 2 }),
      prop('flowerpotSmall', 91, 32.5, { variant: 0 }), prop('flowerpotTipped', 86.5, 33.5, { rot: 0.7 }), prop('flowerpotSmall', 113, 37, { variant: 1 }),
      ...props('brick', [[85, 11, 1.57], [85, 29, 1.57], [110, 38, 0.1], [94, 38, 0.1]]),
      // Blue: planters around the patio, and what belongs to a pool.
      ...wall('planterBox', 85, 100, 85, 106, 2.4, 7), ...wall('planterBox', 85, 72, 85, 78, 2.4, 7),
      ...wall('planterBox', 87, 71, 95, 71, 2.4, 9), ...wall('planterBox', 114, 71, 121, 71, 2.4, 8),
      prop('wateringCan', 120.3, 92, { rot: 1.5 }), prop('ball', 107, 104, { variant: 3 }), prop('slipper', 91, 104, { rot: 0.3, variant: 0 }),
      // Ours.
      ...SPILL,
      ...wall('blockWall', 38, 72, 38, 78, 2, 4), ...wall('blockWall', 38, 98, 38, 104, 2, 4), ...wall('blockWall', 27, 70, 34, 70, 2, 4),
      // Between the corners.
      prop('stump', 8, 64), prop('rake', 33, 47, { rot: 1.1 }), prop('stump', 114, 46),
      prop('boot', 58, 83, { rot: 0.3 }), prop('flowerpotTipped', 66, 28.5, { rot: 2.6 }), prop('wateringCan', 46, 98, { rot: 0.4 }), prop('lantern', 78, 99),
      ...props('rock', [[30, 52], [14, 47], [36, 62], [92, 46], [108, 58], [90, 62], [52, 30], [74, 32], [50, 77], [76, 78], [44, 86], [80, 95], [46, 14], [78, 13]]),
      ...props('pebble', [[46, 60], [78, 48], [58, 68], [66, 40], [16, 60], [106, 48], [50, 92], [72, 86]]),
      ...props('mushroom', [[56, 13], [68, 12], [54, 5], [72, 3], [6, 46], [118, 64]], 1.2),
      ...props('pinecone', [[42, 45], [82, 65], [32, 66], [94, 40]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 2011, 40, 2, 45, 104, 130),
      ...strew(['clover', 'daisy', 'grassTuft'], 2012, 2, 39, 38, 32, 60),
      ...strew(['clover', 'leaf', 'petal'], 2013, 86, 38, 36, 32, 60),
      ...strew(['petal', 'leaf', 'twig'], 2014, 86, 2, 36, 34, 34),
      ...strew(['bottleCap', 'paperclip', 'twig'], 2015, 3, 74, 34, 32, 30),
    ],
  },
  rules: { buildings: [...PLAYER_BUILD_MENU], units: ROSTER, upgrades: [...UPGRADES], support: [...SUPPORTS], unitCap: 150, lighting: 'morning' },
  start: {
    plastic: MILLION,
    power: MILLION,
    camera: at(17.5, 90.5),
    units: [
      { unit: 'trooper', x: 27, y: 82, count: 8 },
      { unit: 'rocketeer', x: 24, y: 81, count: 2 },
      { unit: 'medic', x: 25, y: 85, count: 1 },
      { unit: 'worker', x: 17, y: 94.5, count: 10 },
      { unit: 'dozer', x: 24, y: 94, count: 2 },
      ...TAN.units, ...BLUE.units, ...RED.units, ...HILL.units,
    ],
    buildings: [{ building: 'hq', tx: 17, ty: 87 }, ...TAN.buildings, ...BLUE.buildings, ...RED.buildings, ...HILL.buildings],
    nodes: [
      ...TAN.nodes, ...BLUE.nodes, ...RED.nodes,
      { node: 'toyCastle', x: 26, y: 99, amount: 9000 },
      { node: 'batteryPack', x: 12.5, y: 93.5, amount: 5000 },
      { node: 'toyTruck', x: 46, y: 36, amount: 5000 },
      { node: 'toyRobot', x: 78, y: 72, amount: 5000 },
      { node: 'toyTruck', x: 80, y: 34, amount: 5000 },
      { node: 'toyRobot', x: 44, y: 73, amount: 5000 },
      ...HILL.nodes,
    ],
  },
  zones: [{ id: 'gnome', label: 'The Gnome', x: 62, y: 54, radius: 7, capturable: true, captureTime: 8, supply: { plastic: 100, every: 6 } }],
  tan: leads(CAMPS[0]),
  blue: leads(CAMPS[1]),
  red: leads(CAMPS[2]),
  ants: { waves: [], foragersPerNest: 0 },
  objectives: CAMPS.map(({ army }) => ({
    id: army,
    kind: 'conquer' as const,
    army,
    text: `Knock out the ${ARMIES[army].name} army`,
    hint: { tan: 'North, in the sandbox. They like tanks: bring Corkers.', blue: 'East, on the patio. They like helicopters: bring Half-Tracks.', red: 'The far corner, between the flower pots. They come in crowds: bring Rattlers.' }[army],
    markers: [post(army)],
  })),
  fail: [{ kind: 'noHq', finished: true, reason: 'Your last Command Post is gone. So is the million.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'One million plastic, one million power. I have counted it twice. Build whatever you like, soldiers, and build it quickly: they can see the box from every corner of the yard.' }] },
    { id: 'umber', when: { kind: 'time', at: 22 }, do: [{ kind: 'message', speaker: 'rival', text: 'That box stood in the middle, Resin. In the middle! By my count half of it is tan.', tone: 'warning' }] },
    { id: 'cobalt', when: { kind: 'time', at: 42 }, do: [{ kind: 'message', speaker: 'blue', text: 'Brigadier Cobalt, Blue army. We only came to look. We brought helicopters, to look from higher up.', tone: 'warning' }] },
    { id: 'madder', when: { kind: 'time', at: 62 }, do: [{ kind: 'message', speaker: 'red', text: 'Major Madder, Red army. I do not want half. I want the box, the lid and the yard it is standing in.', tone: 'warning' }] },
    { id: 'gnome', when: { kind: 'time', at: 100 }, do: [{ kind: 'message', speaker: 'scout', text: 'Whoever holds the gnome in the middle gets plastic from it. We do not need any. They do. Just saying.' }, { kind: 'ping', x: 62, y: 54 }] },
    { id: 'neighbours', when: { kind: 'time', at: 210 }, do: [{ kind: 'message', speaker: 'scout', text: 'They shoot at each other as gladly as at us. If two of them are busy, I would not disturb them.' }] },
    { id: 'tan-out', when: { kind: 'objective', id: 'tan' }, do: [{ kind: 'message', speaker: 'rival', text: 'My last Command Post. Very well. We are going home, and we are taking the sand with us.', tone: 'success' }] },
    { id: 'blue-out', when: { kind: 'objective', id: 'blue' }, do: [{ kind: 'message', speaker: 'blue', text: 'Cobalt here. No Command Post, no orders, no Blue army. From up here it looked so easy.', tone: 'success' }] },
    { id: 'red-out', when: { kind: 'objective', id: 'red' }, do: [{ kind: 'message', speaker: 'red', text: 'Fine! Keep the box. Keep the lid. I am keeping one flower pot, and nobody is going to stop me.', tone: 'success' }] },
    {
      id: 'last-one',
      when: {
        kind: 'any',
        of: ([['tan', 'blue'], ['tan', 'red'], ['blue', 'red']] as const).map((two) => ({ kind: 'all' as const, of: two.map((id) => ({ kind: 'objective' as const, id, delay: 7 })) })),
      },
      do: [{ kind: 'message', speaker: 'command', text: 'Two down, one to go. From now on it has nobody left to shoot at but us. Spend something, soldiers. It is only a million.' }],
    },
  ],
  parTime: 1500,
};
