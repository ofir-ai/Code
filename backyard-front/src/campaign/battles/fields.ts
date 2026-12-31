import { BUILDING_DEFS } from '../../shared/catalog';
import type { AntColonyDef, NodeSpawn, ZoneDef } from '../../shared/mission';
import type { HillDef, HoseDef, MapDef, PatchDef, PropDef } from '../../shared/terrain';
import type { Lighting, Vec2 } from '../../shared/types';
import { at, prop, props, strew, wall } from '../missions/kit';

/**
 * Battlefields for two armies. Only one half is written down, the one with the
 * south-west base; the other half is the same ground turned by 180 degrees, so
 * neither army has the better side.
 */
export interface BattleField {
  id: string;
  name: string;
  place: 'Garden' | 'House';
  text: string;
  map: MapDef;
  lighting: Lighting;
  /** Top-left tile of the south-west Command Post. */
  base: { tx: number; ty: number };
  nodes: NodeSpawn[];
  zones: ZoneDef[];
  /** Where wild ants live when they are invited. Top-left tiles of 3x3 entrances. */
  wild: { tx: number; ty: number }[];
  /** How the colonies move about when there are many. */
  scouts: AntColonyDef['scoutRoutes'];
}

interface Half {
  width: number;
  height: number;
  seed: number;
  base: MapDef['base'];
  backdrop: MapDef['backdrop'];
  patches?: PatchDef[];
  hills?: HillDef[];
  hoses?: HoseDef[];
  props?: PropDef[];
  /** Things that look the same from both sides, or lie on the centre. */
  centre?: { patches?: PatchDef[]; hills?: HillDef[]; props?: PropDef[] };
  /** Scattered over the whole map after everything else. */
  loose?: PropDef[];
}

/** Footprints, to turn a base around. */
export const HQ_SIZE = BUILDING_DEFS.hq.size;
const BURROW_SIZE = BUILDING_DEFS.burrow.size;

export const turn = (w: number, h: number, p: Vec2): Vec2 => ({ x: w - p.x, y: h - p.y });

function turnPatch(w: number, h: number, p: PatchDef): PatchDef {
  if (p.shape === 'circle') return { ...p, ...turn(w, h, p) };
  if (p.shape === 'rect') return { ...p, x: w - p.x - p.w, y: h - p.y - p.h };
  return { ...p, points: p.points.map((q) => turn(w, h, q)) };
}

function whole(half: Half): MapDef {
  const { width: w, height: h, centre } = half;
  const both = <T>(list: T[] | undefined, other: (t: T) => T): T[] => (list ?? []).flatMap((t) => [t, other(t)]);
  return {
    width: w,
    height: h,
    seed: half.seed,
    twin: true,
    base: half.base,
    backdrop: half.backdrop,
    patches: [...(centre?.patches ?? []), ...both(half.patches, (p) => turnPatch(w, h, p))],
    hills: [...(centre?.hills ?? []), ...both(half.hills, (p) => ({ ...p, ...turn(w, h, p) }))],
    hoses: both(half.hoses, (p) => ({ ...p, points: p.points.map((q) => turn(w, h, q)) })),
    props: [...(centre?.props ?? []), ...both(half.props, (p) => ({ ...p, ...turn(w, h, p), rot: (p.rot ?? 0) + Math.PI })), ...(half.loose ?? [])],
  };
}

function field(
  info: Pick<BattleField, 'id' | 'name' | 'place' | 'text' | 'lighting' | 'base' | 'scouts'>,
  half: Half,
  rest: { nodes: NodeSpawn[]; middle?: NodeSpawn[]; zones: ZoneDef[]; wild: { tx: number; ty: number }[] },
): BattleField {
  const { width: w, height: h } = half;
  return {
    ...info,
    map: whole(half),
    nodes: [...rest.nodes.flatMap((n) => [n, { ...n, ...turn(w, h, n) }]), ...(rest.middle ?? [])],
    zones: rest.zones,
    wild: rest.wild.flatMap((b) => [b, { tx: w - b.tx - BURROW_SIZE, ty: h - b.ty - BURROW_SIZE }]),
  };
}

const SUPPLY = { plastic: 12, every: 6 };
const zone = (id: string, label: string, x: number, y: number, radius = 5): ZoneDef => ({ id, label, x, y, radius, capturable: true, captureTime: 7, supply: SUPPLY });

const lawn = field(
  {
    id: 'croquet', name: 'Croquet Lawn', place: 'Garden', lighting: 'noon', base: { tx: 13, ty: 62 },
    text: 'Open grass, two garden hoses and three ways across. A good place to start.',
    scouts: [[at(48, 30), at(30, 50), at(20, 60)], [at(48, 50), at(66, 30), at(76, 20)]],
  },
  {
    width: 96, height: 80, seed: 501, base: 'lawn', backdrop: 'hedge',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 15, y: 62, r: 13, rough: 2.2 },
      { surface: 'dirt', shape: 'path', points: [at(22, 56), at(34, 48), at(48, 40)], width: 4 },
      { surface: 'tallgrass', shape: 'circle', x: 11, y: 21, r: 7, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 47, y: 65, r: 5.5, rough: 1.8 },
      { surface: 'sand', shape: 'circle', x: 24, y: 24, r: 8, rough: 1.4 },
    ],
    hills: [{ x: 34, y: 34, r: 9, height: 1.1, plateau: 0.4 }, { x: 15, y: 62, r: 14, height: 0.5, plateau: 0.6 }],
    hoses: [{ points: [at(0, 42), at(9, 44), at(17, 41), at(25, 43)], color: 'green' }],
    props: [
      prop('stump', 36, 58),
      prop('wateringCan', 6, 32, { rot: 0.5 }),
      prop('ball', 31, 70, { variant: 1 }),
      prop('flowerpotSmall', 36, 22, { variant: 1 }),
      prop('sprinkler', 42, 46),
      ...wall('log', 26, 30, 33, 26, 1.6, 8),
      ...props('rock', [[40, 34], [30, 45], [21, 48], [44, 58], [18, 31]]),
      ...props('brick', [[52, 47, 0.4], [28, 62, 1.3], [38, 72, 0.2]]),
      ...props('pebble', [[25, 52], [36, 42], [14, 50], [30, 18]]),
    ],
    centre: { patches: [{ surface: 'dirt', shape: 'circle', x: 48, y: 40, r: 7, rough: 1.6 }] },
    loose: strew(['clover', 'daisy', 'grassTuft', 'leaf'], 501, 2, 2, 92, 76, 150),
  },
  {
    nodes: [
      { node: 'toyRobot', x: 8, y: 59, amount: 1500 },
      { node: 'toyTruck', x: 21, y: 71, amount: 1500 },
      { node: 'batteryPack', x: 7.5, y: 70, amount: 700 },
      { node: 'toyTruck', x: 38, y: 66, amount: 1900 },
      { node: 'toyRobot', x: 17, y: 25, amount: 1900 },
      { node: 'batteryPack', x: 27, y: 38, amount: 900 },
    ],
    middle: [{ node: 'toyCastle', x: 48, y: 26, amount: 2600 }, { node: 'toyCastle', x: 48, y: 54, amount: 2600 }],
    zones: [zone('middle', 'Croquet hoop', 48, 40, 6), zone('west', 'Sandy patch', 25, 24), zone('east', 'Dry corner', 71, 56)],
    wild: [{ tx: 5, ty: 13 }],
  },
);

const patio = field(
  {
    id: 'patio', name: 'Patio Party', place: 'Garden', lighting: 'afternoon', base: { tx: 9, ty: 58 },
    text: 'Flagstones between planter boxes. Narrow lanes, long views, and plenty to hide behind.',
    scouts: [[at(52, 20), at(30, 34), at(18, 50)], [at(52, 56), at(74, 42), at(86, 26)]],
  },
  {
    width: 104, height: 76, seed: 502, base: 'patio', backdrop: 'patio',
    patches: [
      { surface: 'lawn', shape: 'rect', x: 30, y: 60, w: 24, h: 16, rough: 0.8 },
      { surface: 'lawn', shape: 'rect', x: 0, y: 14, w: 14, h: 16, rough: 0.8 },
      { surface: 'tallgrass', shape: 'circle', x: 42, y: 70, r: 4.5, rough: 1.4 },
      { surface: 'dirt', shape: 'circle', x: 12, y: 60, r: 11, rough: 1.6 },
      { surface: 'sand', shape: 'circle', x: 6, y: 22, r: 4.5, rough: 1.2 },
    ],
    props: [
      ...wall('planterBox', 26, 46, 26, 64, 3, 9),
      ...wall('planterBox', 18, 38, 34, 38, 3, 8),
      ...wall('planterBox', 24, 12, 24, 26, 3, 7),
      ...wall('planterBox', 40, 48, 50, 48, 3, 10),
      prop('benchLeg', 38, 26), prop('benchLeg', 46, 26), prop('benchLeg', 38, 32), prop('benchLeg', 46, 32),
      prop('benchSeat', 42, 29, { w: 13, h: 9 }),
      prop('flowerpot', 6, 40, { variant: 1 }),
      prop('flowerpotTipped', 38, 57, { rot: 0.4 }),
      prop('bucket', 14, 8, { variant: 0 }),
      prop('boot', 34, 18, { rot: 0.8 }),
      ...props('brick', [[32, 44, 0.2], [20, 46, 1.2], [44, 42, 0.7], [16, 32, 0.1], [30, 32, 0.9]]),
      ...props('toyBlock', [[36, 42, 0.3], [18, 16, 0.6], [48, 56, 0.2]]),
      ...props('orangePeel', [[34, 52], [12, 34]]),
      ...props('domino', [[28, 30, 0.4], [47, 38, 0.9], [22, 34, 1.4]]),
    ],
    centre: { props: [prop('bowl', 52, 38)] },
    loose: strew(['leaf', 'bottleCap', 'petal', 'twig'], 502, 2, 2, 100, 72, 90),
  },
  {
    nodes: [
      { node: 'toyTruck', x: 7, y: 52, amount: 1500 },
      { node: 'toyRobot', x: 17, y: 68, amount: 1500 },
      { node: 'batteryPack', x: 6, y: 68, amount: 700 },
      { node: 'toyCastle', x: 34, y: 67, amount: 2300 },
      { node: 'toyTruck', x: 9, y: 17, amount: 1900 },
      { node: 'batteryPack', x: 30, y: 22, amount: 900 },
    ],
    middle: [{ node: 'toyCastle', x: 52, y: 30, amount: 2200 }, { node: 'toyCastle', x: 52, y: 46, amount: 2200 }],
    zones: [zone('north', 'Bench corner', 60, 12), zone('south', 'Lawn strip', 44, 64), zone('west', 'Bird bath', 14, 24), zone('east', 'Parasol foot', 90, 52)],
    wild: [{ tx: 2, ty: 4 }],
  },
);

const veg = field(
  {
    id: 'patch', name: 'Vegetable Patch', place: 'Garden', lighting: 'morning', base: { tx: 12, ty: 72 },
    text: 'A wide map of beds, mud and tall leaves. Room for a second base, and for being surprised.',
    scouts: [[at(56, 24), at(30, 40), at(20, 66)], [at(56, 68), at(82, 50), at(92, 24)]],
  },
  {
    width: 112, height: 92, seed: 503, base: 'mulch', backdrop: 'garden',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 16, y: 72, r: 15, rough: 2.4 },
      { surface: 'dirt', shape: 'path', points: [at(26, 66), at(38, 56), at(56, 46)], width: 5 },
      { surface: 'dirt', shape: 'path', points: [at(16, 60), at(14, 44), at(20, 28), at(34, 16)], width: 4.4 },
      { surface: 'mud', shape: 'circle', x: 38, y: 74, r: 6.5, rough: 1.8 },
      { surface: 'water', shape: 'circle', x: 38, y: 76, r: 2.8, rough: 0.8 },
      { surface: 'tallgrass', shape: 'rect', x: 28, y: 30, w: 14, h: 9, rough: 1.4 },
      { surface: 'tallgrass', shape: 'circle', x: 52, y: 80, r: 6, rough: 1.8 },
      { surface: 'lawn', shape: 'circle', x: 14, y: 20, r: 10, rough: 2.2 },
    ],
    hills: [{ x: 16, y: 72, r: 16, height: 0.7, plateau: 0.6 }, { x: 15, y: 20, r: 11, height: 1.3 }, { x: 46, y: 60, r: 8, height: 0.9 }],
    props: [
      ...wall('log', 28, 50, 40, 44, 1.6, 7),
      ...wall('stick', 24, 34, 24, 44, 0.8, 5),
      ...wall('planterBox', 44, 10, 44, 24, 3, 7),
      prop('gnome', 30, 58, { variant: 1 }),
      prop('flowerpotTipped', 22, 52, { rot: 0.9 }),
      prop('trowel', 50, 66, { rot: 0.7 }),
      prop('wateringCan', 4, 48, { rot: 1.2 }),
      ...props('rock', [[42, 50], [34, 64], [20, 40], [8, 34], [48, 34], [30, 80], [28, 24]]),
      ...props('mushroom', [[36, 28], [39, 27], [10, 28], [54, 58]]),
      ...props('eggshell', [[46, 40], [26, 60]]),
      ...props('pinecone', [[38, 36], [16, 34]]),
      ...props('pebble', [[32, 52], [44, 54], [20, 56], [52, 36]]),
    ],
    centre: { patches: [{ surface: 'dirt', shape: 'circle', x: 56, y: 46, r: 8, rough: 1.8 }] },
    loose: strew(['clover', 'leaf', 'twig', 'grassTuft'], 503, 2, 2, 108, 88, 170),
  },
  {
    nodes: [
      { node: 'toyRobot', x: 7, y: 68, amount: 1500 },
      { node: 'toyTruck', x: 21, y: 82, amount: 1500 },
      { node: 'batteryPack', x: 8, y: 81, amount: 700 },
      { node: 'toyCastle', x: 14, y: 22, amount: 2600 },
      { node: 'batteryPack', x: 22, y: 18, amount: 900 },
      { node: 'toyCastle', x: 46, y: 70, amount: 2400 },
      { node: 'toyRobot', x: 34, y: 42, amount: 1400 },
    ],
    zones: [zone('middle', 'Scarecrow', 56, 46, 6), zone('west', 'Clover rise', 20, 30), zone('east', 'Marrow bed', 92, 62)],
    wild: [{ tx: 3, ty: 8 }],
  },
);

const kitchen = field(
  {
    id: 'kitchen', name: 'Kitchen Floor', place: 'House', lighting: 'kitchen', base: { tx: 9, ty: 65 },
    text: 'Bare tiles around the kitchen island. Fast going, breakfast for cover, and a puddle by the dishwasher.',
    scouts: [[at(50, 18), at(24, 34), at(16, 58)], [at(50, 66), at(76, 50), at(84, 26)]],
  },
  {
    width: 100, height: 84, seed: 504, base: 'tile', backdrop: 'kitchen',
    patches: [
      { surface: 'rug', shape: 'rect', x: 4, y: 58, w: 20, h: 20, rough: 0 },
      { surface: 'water', shape: 'circle', x: 34, y: 58, r: 3.8, rough: 1.4 },
      { surface: 'water', shape: 'path', points: [at(34, 58), at(39, 61), at(42, 66)], width: 2, rough: 0.6 },
    ],
    props: [
      prop('chairLeg', 26, 26), prop('chairLeg', 36, 26), prop('chairLeg', 26, 36), prop('chairLeg', 36, 36),
      ...wall('cupboard', 1.5, 46, 13, 46, 4, 12),
      prop('cerealBox', 28, 49, { rot: 0.5, variant: 0 }),
      prop('spoon', 17, 52, { rot: 0.4 }),
      prop('mug', 40, 70, { variant: 1 }),
      prop('jar', 45, 74, { variant: 0 }),
      prop('jar', 30, 74, { variant: 1 }),
      prop('cupboard', 24, 10, { w: 16, h: 5, variant: 0 }),
      ...props('sugarCube', [[30, 44, 0.4], [31.6, 45, 0.1], [22, 42, 0.8], [42, 52, 0.3], [43.2, 53, 0.6], [18, 34, 0.2], [27, 64, 0.5]]),
      ...props('eggshell', [[36, 50], [14, 30]]),
      prop('orangePeel', 40, 34),
      prop('appleCore', 20, 21),
      ...props('domino', [[44, 60, 0.7]]),
    ],
    centre: { props: [prop('cupboard', 50, 42, { w: 22, h: 8, variant: 0 })] },
    loose: strew(['cereal', 'dust', 'bottleCap', 'cereal'], 504, 2, 2, 96, 80, 80),
  },
  {
    nodes: [
      { node: 'toyRobot', x: 7, y: 60, amount: 1500 },
      { node: 'toyTruck', x: 18, y: 76, amount: 1500 },
      { node: 'batteryPack', x: 6, y: 77, amount: 700 },
      { node: 'toyTruck', x: 36, y: 77, amount: 1900 },
      { node: 'toyCastle', x: 31, y: 31, amount: 2300 },
      { node: 'batteryPack', x: 7, y: 34, amount: 900 },
    ],
    middle: [{ node: 'toyRobot', x: 50, y: 30, amount: 1500 }, { node: 'toyRobot', x: 50, y: 54, amount: 1500 }],
    zones: [zone('north', 'Fridge side', 50, 16), zone('south', 'Sink side', 50, 68), zone('west', 'Breakfast corner', 16, 25), zone('east', 'Table corner', 84, 59)],
    wild: [{ tx: 3, ty: 8 }],
  },
);

const living = field(
  {
    id: 'living-room', name: 'Living Room', place: 'House', lighting: 'lounge', base: { tx: 10, ty: 60 },
    text: 'Floorboards around a big rug. Cushions, books and a train that has stopped for good.',
    scouts: [[at(54, 16), at(34, 30), at(18, 54)], [at(54, 64), at(74, 50), at(90, 26)]],
  },
  {
    width: 108, height: 80, seed: 505, base: 'wood', backdrop: 'lounge',
    patches: [{ surface: 'carpet', shape: 'rect', x: 2, y: 54, w: 24, h: 22, rough: 0 }],
    hoses: [{ points: [at(0, 40), at(8, 41), at(15, 38), at(21, 41)], color: 'cable' }],
    props: [
      prop('cushion', 36, 66, { rot: 0.3, variant: 0 }),
      prop('cushion', 22, 27, { rot: 0.9, variant: 1 }),
      prop('toyTrain', 43, 50, { rot: 0.35, variant: 0 }),
      prop('book', 30, 46, { rot: 0.3, variant: 1 }), prop('book', 34, 41, { rot: 1.2, variant: 4 }), prop('book', 40, 28, { rot: 0.5, variant: 2 }),
      prop('slipper', 30, 58, { rot: 1.0, variant: 0 }), prop('slipper', 12, 20, { rot: 0.3, variant: 0 }),
      prop('yarn', 44, 38, { variant: 0 }),
      prop('chairLeg', 32, 12), prop('chairLeg', 44, 12), prop('chairLeg', 32, 22), prop('chairLeg', 44, 22),
      prop('powerStrip', 24, 41.4, { rot: 0.1 }),
      prop('mug', 48, 70, { variant: 2 }),
      ...props('toyBlock', [[26, 34, 0.3], [18, 46, 0.7], [40, 58, 0.2]]),
      ...props('dice', [[36, 52, 0.4], [29, 28, 0.8]]),
      ...props('crayon', [[38, 34, 0.6], [22, 50, 1.9], [46, 60, 0.3]]),
      ...props('marble', [[33, 49], [47, 44], [26, 22]]),
    ],
    centre: { patches: [{ surface: 'rug', shape: 'rect', x: 32, y: 24, w: 44, h: 32, rough: 0 }] },
    loose: strew(['dust', 'paperclip', 'dust', 'bottleCap'], 505, 2, 2, 104, 76, 70),
  },
  {
    nodes: [
      { node: 'toyTruck', x: 7, y: 55, amount: 1500 },
      { node: 'toyRobot', x: 18, y: 71, amount: 1500 },
      { node: 'batteryPack', x: 6, y: 71, amount: 700 },
      { node: 'toyCastle', x: 42, y: 74, amount: 2300 },
      { node: 'toyTruck', x: 10, y: 28, amount: 1900 },
      { node: 'batteryPack', x: 38, y: 17, amount: 900 },
    ],
    middle: [{ node: 'toyCastle', x: 54, y: 32, amount: 2200 }, { node: 'toyCastle', x: 54, y: 48, amount: 2200 }],
    zones: [zone('middle', 'Rug', 54, 40, 6), zone('north', 'Under the table', 54, 14), zone('south', 'Fireside', 54, 66)],
    wild: [{ tx: 3, ty: 8 }],
  },
);

const play = field(
  {
    id: 'playroom', name: 'Playroom', place: 'House', lighting: 'morning', base: { tx: 8, ty: 53 },
    text: 'A small room, a wall of blocks and very little time. Attacks come early here.',
    scouts: [[at(44, 14), at(24, 28), at(14, 46)], [at(44, 56), at(64, 42), at(74, 24)]],
  },
  {
    width: 88, height: 70, seed: 506, base: 'carpet', backdrop: 'playroom',
    patches: [
      { surface: 'rug', shape: 'rect', x: 3, y: 46, w: 20, h: 20, rough: 0 },
      { surface: 'wood', shape: 'rect', x: 0, y: 0, w: 88, h: 8, rough: 0 },
    ],
    props: [
      ...wall('blockWall', 24, 32, 24, 46, 2, 5),
      ...wall('blockWall', 24, 32, 33, 32, 2, 5),
      ...wall('blockWall', 34, 50, 34, 62, 2, 4),
      prop('blockTower', 24, 50), prop('blockTower', 34, 46), prop('blockTower', 38, 24),
      prop('toyTrain', 14, 34, { rot: 0.2, variant: 1 }),
      prop('ball', 32, 40, { variant: 0 }),
      prop('cushion', 30, 18, { rot: 0.5, variant: 2 }),
      prop('book', 40, 34, { rot: 0.8, variant: 3 }),
      prop('yarn', 12, 22, { variant: 2 }),
      ...props('dice', [[28, 28, 0.3], [30, 54, 0.6], [38, 40, 0.1]]),
      ...props('crayon', [[20, 28, 0.4], [40, 46, 1.2], [29, 60, 0.7], [18, 42, 2.0]]),
      ...props('domino', [[36, 30, 0.2], [37.4, 30.6, 0.3], [38.8, 31.4, 0.5], [16, 16, 0.8]]),
      ...props('marble', [[34, 35], [21, 22], [40, 56]]),
    ],
    loose: strew(['paperclip', 'dust', 'bottleCap'], 506, 2, 2, 84, 66, 50),
  },
  {
    nodes: [
      { node: 'toyRobot', x: 5.5, y: 48, amount: 1500 },
      { node: 'toyTruck', x: 16, y: 63, amount: 1500 },
      { node: 'batteryPack', x: 5.5, y: 63, amount: 700 },
      { node: 'toyTruck', x: 28, y: 57, amount: 1800 },
      { node: 'toyCastle', x: 8, y: 26, amount: 2200 },
      { node: 'batteryPack', x: 28, y: 37, amount: 900 },
    ],
    middle: [{ node: 'toyCastle', x: 44, y: 24, amount: 2000 }, { node: 'toyCastle', x: 44, y: 46, amount: 2000 }],
    zones: [zone('middle', 'Block gate', 44, 35, 5), zone('west', 'Shelf corner', 18, 13), zone('east', 'Toy box', 70, 57)],
    wild: [{ tx: 3, ty: 11 }],
  },
);

export const FIELDS: readonly BattleField[] = [lawn, patio, veg, kitchen, living, play];
