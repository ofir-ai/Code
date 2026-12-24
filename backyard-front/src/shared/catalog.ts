import type {
  AntBuildingType,
  AntUnitType,
  BuildingType,
  NodeType,
  PlayerBuildingType,
  PlayerUnitType,
  ResourceKind,
  UnitType,
} from './types';
import type { ShotKind } from './events';

/**
 * Balance data and player-facing names. The simulation reads the numbers, the
 * HUD reads the same numbers for tooltips. Distances in tiles, times in
 * seconds. Numeric values may be tuned by the simulation owner; adding or
 * renaming fields goes through the lead.
 */

export interface Cost {
  plastic: number;
  power: number;
}

export interface WeaponDef {
  shot: ShotKind;
  damage: number;
  cooldown: number;
  range: number;
  minRange?: number;
  splash?: number;
  /** Tiles per second; omitted = instant. */
  projectileSpeed?: number;
  /** Damage multipliers. 'heavy' = armour >= 2. */
  vsBuilding?: number;
  vsHeavy?: number;
  /** Multiplier against small, unarmoured targets. */
  vsLight?: number;
}

export interface UnitDef {
  name: string;
  plural: string;
  /** Battlefield role in a few words, for tooltips. */
  role: string;
  description: string;
  cost: Cost;
  buildTime: number;
  hp: number;
  /** Flat reduction per hit (min 1 damage). */
  armor: number;
  speed: number;
  radius: number;
  vision: number;
  weapon: WeaponDef | null;
  heal?: { perSecond: number; range: number };
  /** Cargo per gathering trip. */
  carry?: number;
  gatherPerSecond?: number;
  /** Progress contributed to construction (1 = one worker at nominal speed). */
  buildSpeed?: number;
  vehicle: boolean;
  trainedAt?: PlayerBuildingType;
  requires: PlayerBuildingType[];
  /** Keyboard key in the training card. */
  hotkey?: string;
}

export interface BuildingDef {
  name: string;
  role: string;
  description: string;
  cost: Cost;
  buildTime: number;
  hp: number;
  armor: number;
  /** Footprint edge in tiles (square). */
  size: number;
  vision: number;
  weapon: WeaponDef | null;
  dropOff: boolean;
  /** Power generated per minute. */
  powerPerMinute?: number;
  trains: PlayerUnitType[];
  requires: PlayerBuildingType[];
  hotkey?: string;
  /** Can the player place it at all? */
  constructible: boolean;
}

export const UNIT_DEFS: Record<UnitType, UnitDef> = {
  worker: {
    name: 'Hauler', plural: 'Haulers', role: 'Gathers, builds, repairs',
    description: 'Strips broken toys for plastic, carries it to a depot, and puts up every structure in the base.',
    cost: { plastic: 50, power: 0 }, buildTime: 10, hp: 50, armor: 0, speed: 2.7, radius: 0.36, vision: 7,
    weapon: { shot: 'bite', damage: 4, cooldown: 1, range: 0.9 },
    carry: 10, gatherPerSecond: 2.2, buildSpeed: 1, vehicle: false, trainedAt: 'hq', requires: [], hotkey: 'Q',
  },
  trooper: {
    name: 'Trooper', plural: 'Troopers', role: 'Light infantry',
    description: 'Cheap, dependable rifle infantry. Strong in groups and behind cover.',
    cost: { plastic: 60, power: 0 }, buildTime: 9, hp: 80, armor: 0, speed: 2.7, radius: 0.36, vision: 9,
    weapon: { shot: 'rifle', damage: 9, cooldown: 0.8, range: 6.5 },
    vehicle: false, trainedAt: 'barracks', requires: [], hotkey: 'Q',
  },
  scout: {
    name: 'Skater', plural: 'Skaters', role: 'Fast scout',
    description: 'Rides a bottle-cap skateboard. Sees far, moves fast, folds in a straight fight.',
    cost: { plastic: 45, power: 0 }, buildTime: 7, hp: 50, armor: 0, speed: 4.8, radius: 0.38, vision: 14,
    weapon: { shot: 'rifle', damage: 6, cooldown: 0.7, range: 5.5 },
    vehicle: false, trainedAt: 'barracks', requires: [], hotkey: 'E',
  },
  medic: {
    name: 'Patcher', plural: 'Patchers', role: 'Support: heals infantry',
    description: 'Glues cracked soldiers back together. Follows the squad and heals whoever is hurt nearby.',
    cost: { plastic: 80, power: 0 }, buildTime: 12, hp: 65, armor: 0, speed: 2.8, radius: 0.36, vision: 8,
    weapon: null, heal: { perSecond: 8, range: 4 },
    vehicle: false, trainedAt: 'barracks', requires: [], hotkey: 'R',
  },
  lobber: {
    name: 'Lobber', plural: 'Lobbers', role: 'Support: long-range splash',
    description: 'Lobs popping caps over the front line. Devastating against packed ants, helpless up close.',
    cost: { plastic: 110, power: 0 }, buildTime: 14, hp: 65, armor: 0, speed: 2.3, radius: 0.38, vision: 9,
    weapon: { shot: 'lob', damage: 30, cooldown: 2.6, range: 9.5, minRange: 2.5, splash: 1.7, projectileSpeed: 9, vsBuilding: 1.5 },
    vehicle: false, trainedAt: 'barracks', requires: ['depot'], hotkey: 'T',
  },
  sprayer: {
    name: 'Sprayer', plural: 'Sprayers', role: 'Close-range swarm killer',
    description: 'Carries a pump tank of bug spray. Soaks everything in a short cone.',
    cost: { plastic: 110, power: 25 }, buildTime: 14, hp: 115, armor: 1, speed: 2.4, radius: 0.4, vision: 8,
    weapon: { shot: 'spray', damage: 9, cooldown: 0.4, range: 3.4, splash: 1.3, vsBuilding: 0.7 },
    vehicle: false, trainedAt: 'barracks', requires: ['power'], hotkey: 'F',
  },
  tank: {
    name: 'Windup Tank', plural: 'Windup Tanks', role: 'Armoured breakthrough',
    description: 'A tin tank with a spring motor and a real cannon. Shrugs off light bites and cracks ant structures.',
    cost: { plastic: 220, power: 60 }, buildTime: 24, hp: 440, armor: 3, speed: 2.1, radius: 0.85, vision: 9,
    weapon: { shot: 'cannon', damage: 48, cooldown: 1.8, range: 7.5, splash: 1.2, projectileSpeed: 18, vsBuilding: 1.8, vsHeavy: 1.4 },
    vehicle: true, trainedAt: 'workshop', requires: ['power'], hotkey: 'Q',
  },
  truck: {
    name: 'Supply Truck', plural: 'Supply Trucks', role: 'Convoy',
    description: 'Unarmed toy truck. Rolls only while an escort is close.',
    cost: { plastic: 0, power: 0 }, buildTime: 0, hp: 420, armor: 1, speed: 1.9, radius: 0.8, vision: 7,
    weapon: null, vehicle: true, requires: [],
  },
  antWorker: {
    name: 'Forager', plural: 'Foragers', role: 'Gathers food',
    description: 'Hauls crumbs back to the nest. Every load feeds the next raid.',
    cost: { plastic: 0, power: 0 }, buildTime: 6, hp: 32, armor: 0, speed: 2.4, radius: 0.36, vision: 6,
    weapon: { shot: 'bite', damage: 3, cooldown: 1, range: 0.8 }, carry: 6, gatherPerSecond: 2, vehicle: false, requires: [],
  },
  antScout: {
    name: 'Prowler', plural: 'Prowlers', role: 'Probes routes',
    description: 'Fast and nosy. If it gets home, a raid follows its trail.',
    cost: { plastic: 0, power: 0 }, buildTime: 6, hp: 38, armor: 0, speed: 4.2, radius: 0.34, vision: 9,
    weapon: { shot: 'bite', damage: 5, cooldown: 0.8, range: 0.8 }, vehicle: false, requires: [],
  },
  antSoldier: {
    name: 'Biter', plural: 'Biters', role: 'Melee fighter',
    description: 'Big jaws, no fear. The bulk of every attack.',
    cost: { plastic: 0, power: 0 }, buildTime: 8, hp: 78, armor: 0, speed: 3, radius: 0.42, vision: 8,
    weapon: { shot: 'bite', damage: 10, cooldown: 0.9, range: 0.9 }, vehicle: false, requires: [],
  },
  antSpitter: {
    name: 'Spitter', plural: 'Spitters', role: 'Ranged acid',
    description: 'Sprays acid from behind the Biters. Cover halves the sting.',
    cost: { plastic: 0, power: 0 }, buildTime: 10, hp: 52, armor: 0, speed: 2.4, radius: 0.42, vision: 9,
    weapon: { shot: 'acid', damage: 12, cooldown: 1.7, range: 6, splash: 0.6, projectileSpeed: 10 }, vehicle: false, requires: [],
  },
  antMajor: {
    name: 'Crusher', plural: 'Crushers', role: 'Armoured wall-breaker',
    description: 'A boulder with legs. Chews through barricades and shrugs off rifles. Bring Lobbers or a tank.',
    cost: { plastic: 0, power: 0 }, buildTime: 20, hp: 340, armor: 3, speed: 1.9, radius: 0.75, vision: 8,
    weapon: { shot: 'bite', damage: 30, cooldown: 1.5, range: 1.1, vsBuilding: 1.8 }, vehicle: false, requires: [],
  },
};

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  hq: {
    name: 'Command Post', role: 'Headquarters', description: 'Trains Haulers and accepts plastic. Lose every Command Post and the mission is over.',
    cost: { plastic: 300, power: 0 }, buildTime: 35, hp: 2400, armor: 2, size: 4, vision: 11,
    weapon: null, dropOff: true, trains: ['worker'], requires: [], hotkey: 'H', constructible: true,
  },
  depot: {
    name: 'Depot', role: 'Drop-off point', description: 'Haulers unload here. Place it next to broken toys to shorten the trip.',
    cost: { plastic: 100, power: 0 }, buildTime: 14, hp: 700, armor: 1, size: 3, vision: 8,
    weapon: null, dropOff: true, trains: [], requires: ['hq'], hotkey: 'E', constructible: true,
  },
  barracks: {
    name: 'Barracks', role: 'Trains infantry', description: 'Trains Troopers, Skaters, Patchers, Lobbers and Sprayers.',
    cost: { plastic: 150, power: 0 }, buildTime: 20, hp: 950, armor: 1, size: 3, vision: 8,
    weapon: null, dropOff: false, trains: ['trooper', 'scout', 'medic', 'lobber', 'sprayer'], requires: ['hq'], hotkey: 'B', constructible: true,
  },
  power: {
    name: 'Battery Station', role: 'Generates power', description: 'Produces power over time for advanced units and structures.',
    cost: { plastic: 120, power: 0 }, buildTime: 16, hp: 500, armor: 0, size: 2, vision: 6,
    weapon: null, dropOff: false, powerPerMinute: 40, trains: [], requires: ['hq'], hotkey: 'P', constructible: true,
  },
  workshop: {
    name: 'Workshop', role: 'Builds vehicles', description: 'Assembles Windup Tanks.',
    cost: { plastic: 220, power: 40 }, buildTime: 28, hp: 1200, armor: 1, size: 4, vision: 8,
    weapon: null, dropOff: false, trains: ['tank'], requires: ['barracks', 'power'], hotkey: 'K', constructible: true,
  },
  barricade: {
    name: 'Barricade', role: 'Blocks a path', description: 'Popsicle-stick wall. Place several in a row to slow a rush.',
    cost: { plastic: 15, power: 0 }, buildTime: 3.5, hp: 300, armor: 2, size: 1, vision: 2,
    weapon: null, dropOff: false, trains: [], requires: [], hotkey: 'R', constructible: true,
  },
  gunnest: {
    name: 'Cap Gun Nest', role: 'Defensive emplacement', description: 'Rapid-fire emplacement. Holds a choke point against Biters.',
    cost: { plastic: 120, power: 0 }, buildTime: 14, hp: 480, armor: 1, size: 2, vision: 9,
    weapon: { shot: 'mg', damage: 8, cooldown: 0.35, range: 8 }, dropOff: false, trains: [], requires: ['barracks'], hotkey: 'G', constructible: true,
  },
  zapper: {
    name: 'Zapper', role: 'Powered splash emplacement', description: 'Repurposed bug zapper. Arcs through whole groups at once.',
    cost: { plastic: 160, power: 60 }, buildTime: 18, hp: 440, armor: 1, size: 2, vision: 9,
    weapon: { shot: 'zap', damage: 34, cooldown: 1.6, range: 7.5, splash: 2, vsHeavy: 1.5 }, dropOff: false, trains: [], requires: ['power'], hotkey: 'Z', constructible: true,
  },
  lightpost: {
    name: 'Light Post', role: 'Extends vision', description: 'Keeps an area lit and watched, even at night.',
    cost: { plastic: 40, power: 5 }, buildTime: 5, hp: 180, armor: 0, size: 1, vision: 13,
    weapon: null, dropOff: false, trains: [], requires: ['power'], hotkey: 'L', constructible: true,
  },
  outpost: {
    name: 'Outpost', role: 'Forward position', description: 'A dug-in friendly position with its own drop-off crate.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 1400, armor: 2, size: 3, vision: 11,
    weapon: null, dropOff: true, trains: [], requires: [], constructible: false,
  },
  nest: {
    name: 'Ant Nest', role: 'Colony entrance', description: 'The colony pours out of here.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 4200, armor: 3, size: 5, vision: 11,
    weapon: null, dropOff: true, trains: [], requires: [], constructible: false,
  },
  burrow: {
    name: 'Nest Entrance', role: 'Secondary entrance', description: 'Close it and the ants lose a way up.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 1100, armor: 1, size: 3, vision: 9,
    weapon: null, dropOff: true, trains: [], requires: [], constructible: false,
  },
  mound: {
    name: 'Dirt Mound', role: 'Blocks a route', description: 'Packed dirt piled across the path. A tank cannon opens it fastest.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 700, armor: 4, size: 3, vision: 3,
    weapon: null, dropOff: false, trains: [], requires: [], constructible: false,
  },
};

export interface NodeDef {
  name: string;
  resource: ResourceKind;
  radius: number;
  description: string;
}

export const NODE_DEFS: Record<NodeType, NodeDef> = {
  toyTruck: { name: 'Broken Toy Truck', resource: 'plastic', radius: 1.2, description: 'Strip it for plastic.' },
  toyRobot: { name: 'Broken Robot', resource: 'plastic', radius: 1.1, description: 'Strip it for plastic.' },
  toyCastle: { name: 'Collapsed Toy Castle', resource: 'plastic', radius: 1.7, description: 'A big pile of plastic.' },
  batteryPack: { name: 'Battery Pack', resource: 'power', radius: 1.0, description: 'Still has some charge. Haulers can carry it home as power.' },
  crumbs: { name: 'Crumbs', resource: 'food', radius: 0.9, description: 'Ant food. Foragers will come for it.' },
};

export const PLAYER_BUILD_MENU: PlayerBuildingType[] = [
  'hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost',
];
export const COMBAT_UNITS: PlayerUnitType[] = ['trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank'];
export const ANT_UNITS: AntUnitType[] = ['antWorker', 'antScout', 'antSoldier', 'antSpitter', 'antMajor'];
export const ANT_BUILDINGS: AntBuildingType[] = ['nest', 'burrow', 'mound'];
export const MAX_QUEUE = 6;
export const COVER_DAMAGE_MULTIPLIER = 0.6;

export const isAntUnit = (t: UnitType): t is AntUnitType => (ANT_UNITS as UnitType[]).includes(t);
export const isAntBuilding = (t: BuildingType): t is AntBuildingType => (ANT_BUILDINGS as BuildingType[]).includes(t);

export const SPEAKERS = {
  command: 'Colonel Resin',
  engineer: 'Sergeant Sprue',
  scout: 'Corporal Dash',
  field: 'Lieutenant Mold',
} as const;
