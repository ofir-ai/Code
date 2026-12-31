import {
  isRival,
  type AntBuildingType,
  type AntUnitType,
  type BuildingType,
  type Faction,
  type NodeType,
  type PlayerBuildingType,
  type PlayerUnitType,
  type ResourceKind,
  type RivalId,
  type SupportId,
  type UnitType,
  type UpgradeId,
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

/** An amount of plastic or power as it is written: 950, 2400, 12,500, 1,000,000. */
export const amount = (n: number): string => (n < 10000 ? `${n}` : `${n}`.replace(/\B(?=(\d{3})+$)/g, ','));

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
  /** What it can reach. Default 'ground'. */
  targets?: 'ground' | 'air' | 'both';
  /** Multiplier against flying targets. */
  vsAir?: number;
  /** Comes down from above, so frontal armour does not help against it. */
  indirect?: boolean;
  /** Shoots at up to this many different targets at once. */
  multi?: number;
  /** Seconds that ground ants hit by it are slowed down. */
  slow?: number;
  /** The shooter is used up by the shot. */
  selfDestruct?: boolean;
  /** Seconds of visible preparation before each shot. */
  windup?: number;
  /** Soaks or burns the spores away: a Hollow Ant beaten by it stays down. */
  cleans?: boolean;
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
  /** Height above the ground for flying units; they ignore walls and terrain. */
  air?: number;
  /** The gun turns independently of the body and fires on the move. */
  turret?: boolean;
  /** Works instead of fighting: never counts as an escort or takes a zone. */
  civilian?: boolean;
  /** Damage multiplier for shots from the front. */
  frontArmor?: number;
  /** Radians per second; overrides the usual turning speed. */
  turnRate?: number;
  /** Separate gun of anti-air Spitters. */
  airWeapon?: WeaponDef;
  /** Fixes one vehicle or structure at a time, without using plastic. */
  mend?: { perSecond: number; range: number };
  /** Hit points of dirt shovelled away per second. */
  digSpeed?: number;
  /** Sticker pads carried and how they behave. Times in seconds. */
  pads?: { max: number; refill: number; radius: number; life: number; catches: number; slow: number };
  /** Mines carried. They are laid one at a time and hidden from the other army. Times in seconds. */
  mines?: { max: number; refill: number };
  /** Finds hidden mines within this many tiles. */
  detects?: number;
  /** One of a kind: only one on the field, and it gets its breath back out of a fight. */
  hero?: { regen: number };
  /** Soldiers of the same army this close hit harder. Several leaders do not add up. */
  rally?: { radius: number; damage: number };
  /** Strengthens friends around it. */
  aura?: { radius: number; damageTaken: number; damageDealt: number; regen: number };
  /** Gets up again when it falls in the dark, at most `times` times. */
  rises?: { after: number; times: number; hp: number };
  /** Breaks off by itself below this share of its hit points. */
  retreatAt?: number;
  /** Some building of the player must have this improvement. */
  requiresUpgrade?: UpgradeId;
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
  /** Some building of the player must have this improvement. */
  requiresUpgrade?: UpgradeId;
  /** Closes up in the dark and can only be hurt while light falls on it. */
  opensInLight?: boolean;
  /** No weapon gets through. */
  crushOnly?: boolean;
}

/** An improvement fitted to a standing building, which keeps working meanwhile. */
export interface UpgradeDef {
  name: string;
  role: string;
  description: string;
  building: PlayerBuildingType;
  cost: Cost;
  time: number;
  requires: PlayerBuildingType[];
  /** Another improvement that must stand first, anywhere. */
  requiresUpgrade?: UpgradeId;
  /** Only one of these can ever be fitted to the same building. */
  excludes?: UpgradeId[];
  /** Extra hit points once it is done. */
  hp?: number;
  /** Replaces the building's weapon. */
  weapon?: WeaponDef;
  /** The building goes by this name afterwards. */
  renames?: string;
  hotkey: string;
}

export interface SupportDef {
  name: string;
  role: string;
  description: string;
  cost: Cost;
  /** Seconds before it can be called again. */
  cooldown: number;
  /** Seconds until it arrives. */
  delay: number;
  /** The player picks a spot on the map. */
  targeted: boolean;
  requiresUpgrade: UpgradeId;
  hotkey: string;
  plastic?: number;
  reveal?: { radius: number; seconds: number };
}

export const UNIT_DEFS: Record<UnitType, UnitDef> = {
  worker: {
    name: 'Hauler', plural: 'Haulers', role: 'Gathers, builds, repairs',
    description: 'Strips broken toys for plastic, carries it to a depot, and puts up every structure in the base.',
    cost: { plastic: 50, power: 0 }, buildTime: 10, hp: 50, armor: 0, speed: 2.7, radius: 0.36, vision: 7,
    weapon: { shot: 'bite', damage: 4, cooldown: 1, range: 0.9 },
    carry: 10, gatherPerSecond: 2.2, buildSpeed: 1, vehicle: false, civilian: true, trainedAt: 'hq', requires: [], hotkey: 'Q',
  },
  trooper: {
    name: 'Trooper', plural: 'Troopers', role: 'Light infantry',
    description: 'Cheap, dependable rifle infantry. Strong in groups and behind cover.',
    cost: { plastic: 60, power: 0 }, buildTime: 9, hp: 80, armor: 0, speed: 2.7, radius: 0.36, vision: 9,
    weapon: { shot: 'rifle', damage: 9, cooldown: 0.8, range: 6.5, targets: 'both', vsAir: 0.5 },
    vehicle: false, trainedAt: 'barracks', requires: [], hotkey: 'Q',
  },
  scout: {
    name: 'Skater', plural: 'Skaters', role: 'Fast scout',
    description: 'Rides a bottle-cap skateboard. Sees far, moves fast, folds in a straight fight.',
    cost: { plastic: 45, power: 0 }, buildTime: 7, hp: 50, armor: 0, speed: 4.8, radius: 0.38, vision: 14,
    weapon: { shot: 'rifle', damage: 6, cooldown: 0.7, range: 5.5, targets: 'both', vsAir: 0.5 },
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
    weapon: { shot: 'lob', damage: 30, cooldown: 2.6, range: 9.5, minRange: 2.5, splash: 1.7, projectileSpeed: 9, vsBuilding: 1.5, indirect: true },
    vehicle: false, trainedAt: 'barracks', requires: ['depot'], requiresUpgrade: 'locker', hotkey: 'T',
  },
  sprayer: {
    name: 'Sprayer', plural: 'Sprayers', role: 'Close-range swarm killer',
    description: 'Carries a pump tank of bug spray. Soaks everything in a short cone.',
    cost: { plastic: 110, power: 25 }, buildTime: 14, hp: 115, armor: 1, speed: 2.4, radius: 0.4, vision: 8,
    weapon: { shot: 'spray', damage: 9, cooldown: 0.4, range: 3.4, splash: 1.3, vsBuilding: 0.7, cleans: true },
    vehicle: false, trainedAt: 'barracks', requires: ['power'], requiresUpgrade: 'locker', hotkey: 'F',
  },
  tank: {
    name: 'Windup Tank', plural: 'Windup Tanks', role: 'Armoured breakthrough',
    description: 'A tin tank with a spring motor and a real cannon. Shrugs off light bites and cracks ant structures.',
    cost: { plastic: 220, power: 60 }, buildTime: 24, hp: 440, armor: 3, speed: 2.1, radius: 0.85, vision: 9,
    weapon: { shot: 'cannon', damage: 48, cooldown: 1.8, range: 7.5, splash: 1.2, projectileSpeed: 18, vsBuilding: 1.8, vsHeavy: 1.4 },
    vehicle: true, turret: true, trainedAt: 'workshop', requires: ['power'], hotkey: 'Q',
  },
  truck: {
    name: 'Supply Truck', plural: 'Supply Trucks', role: 'Convoy',
    description: 'Unarmed toy truck. Rolls only while an escort is close.',
    cost: { plastic: 0, power: 0 }, buildTime: 0, hp: 420, armor: 1, speed: 1.9, radius: 0.8, vision: 7,
    weapon: null, vehicle: true, civilian: true, requires: [],
  },
  scrapHauler: {
    name: 'Scrap Hauler', plural: 'Scrap Haulers', role: 'Bulk gathering',
    description: 'Dump truck with a grabber. Carries three times what a Hauler can, unloads at the nearest Depot and goes back for more. Too wide for narrow gaps, and it cannot shoot back.',
    cost: { plastic: 130, power: 0 }, buildTime: 16, hp: 240, armor: 1, speed: 2.5, radius: 0.8, vision: 7,
    weapon: null, carry: 30, gatherPerSecond: 5, vehicle: true, civilian: true, trainedAt: 'hq', requires: [], hotkey: 'E',
  },
  dozer: {
    name: 'Toy Dozer', plural: 'Toy Dozers', role: 'Builds, clears dirt',
    description: 'Puts up structures more than twice as fast as a Hauler, shovels Dirt Mounds out of the way and fills in Tunnel Exits.',
    cost: { plastic: 120, power: 0 }, buildTime: 14, hp: 300, armor: 2, speed: 2.3, radius: 0.8, vision: 7,
    weapon: null, buildSpeed: 2.4, digSpeed: 42, vehicle: true, civilian: true, trainedAt: 'hq', requires: [], hotkey: 'R',
  },
  buggy: {
    name: 'Patch-Up Buggy', plural: 'Patch-Up Buggies', role: 'Support: repairs and heals',
    description: 'Glue bottle on wheels. Repairs one vehicle or structure at a time for free and slowly heals all infantry around it. Unarmed.',
    cost: { plastic: 130, power: 20 }, buildTime: 15, hp: 190, armor: 1, speed: 3.2, radius: 0.7, vision: 8,
    weapon: null, heal: { perSecond: 3.5, range: 5 }, mend: { perSecond: 14, range: 3.5 },
    vehicle: true, trainedAt: 'workshop', requires: ['power'], hotkey: 'E',
  },
  halftrack: {
    name: 'Spring Half-Track', plural: 'Spring Half-Tracks', role: 'Fast escort, anti-swarm, anti-air',
    description: 'Outruns the Windup Tank and keeps firing on the move. Shreds Biters and Winged Raiders, but its light rounds hardly scratch a Crusher.',
    cost: { plastic: 150, power: 30 }, buildTime: 16, hp: 280, armor: 2, speed: 3.3, radius: 0.8, vision: 9,
    weapon: { shot: 'mg', damage: 6, cooldown: 0.28, range: 6.5, targets: 'both', vsAir: 1.6, vsHeavy: 0.8, vsBuilding: 0.6 },
    vehicle: true, turret: true, trainedAt: 'workshop', requires: ['power'], hotkey: 'R',
  },
  helicopter: {
    name: 'Windup Helicopter', plural: 'Windup Helicopters', role: 'Flying scout, light support',
    description: 'Flies over walls and water, sees far, and peppers ground ants. Cannot take objectives. Falls back to the Workshop when Winged Raiders or anti-air Spitters hurt it badly.',
    cost: { plastic: 160, power: 80 }, buildTime: 22, hp: 170, armor: 0, speed: 5.2, radius: 0.75, vision: 14,
    weapon: { shot: 'rifle', damage: 6, cooldown: 0.36, range: 5.5, vsBuilding: 0.5 },
    vehicle: true, turret: true, air: 3.1, retreatAt: 0.35, trainedAt: 'workshop', requires: ['power'], requiresUpgrade: 'gearworks', hotkey: 'T',
  },
  stickerLayer: {
    name: 'Sticker-Layer', plural: 'Sticker-Layers', role: 'Support: slows ground ants',
    description: 'Tape dispenser on wheels. Puts down up to four sticky pads that slow every ground ant stepping on them. New stickers are printed over time.',
    cost: { plastic: 100, power: 20 }, buildTime: 12, hp: 170, armor: 1, speed: 2.9, radius: 0.7, vision: 8,
    weapon: null, pads: { max: 4, refill: 28, radius: 1.8, life: 100, catches: 12, slow: 3.2 },
    vehicle: true, trainedAt: 'workshop', requires: ['power'], requiresUpgrade: 'gearworks', hotkey: 'F',
  },
  popbot: {
    name: 'Pop-Up Bot', plural: 'Pop-Up Bots', role: 'Disposable foam burst',
    description: 'Runs into a packed swarm, pops its lid and soaks everything around it in toy foam. Works once.',
    cost: { plastic: 45, power: 10 }, buildTime: 7, hp: 80, armor: 0, speed: 3.9, radius: 0.42, vision: 7,
    weapon: { shot: 'foam', damage: 60, cooldown: 1, range: 1.1, splash: 3, slow: 2.5, selfDestruct: true, indirect: true, vsBuilding: 0.8, cleans: true },
    vehicle: true, trainedAt: 'workshop', requires: ['power'], requiresUpgrade: 'gearworks', hotkey: 'G',
  },
  mortar: {
    name: 'Foam Mortar Cart', plural: 'Foam Mortar Carts', role: 'Indirect siege fire',
    description: 'Lobs foam rounds over walls from far behind the line. Ignores the shield of a Nest Guard and cracks nest entrances. Helpless against anything that gets close.',
    cost: { plastic: 190, power: 50 }, buildTime: 22, hp: 170, armor: 1, speed: 1.9, radius: 0.8, vision: 9,
    weapon: { shot: 'foam', damage: 44, cooldown: 3.4, range: 12, minRange: 4.5, splash: 2.2, projectileSpeed: 8, vsBuilding: 2, indirect: true, slow: 1.2, cleans: true },
    vehicle: true, trainedAt: 'workshop', requires: ['power'], requiresUpgrade: 'gearworks', hotkey: 'C',
  },
  marksman: {
    name: 'Longshot', plural: 'Longshots', role: 'Sniper: single targets from afar',
    description: 'Lies flat behind a drinking-straw rifle. Drops a soldier or a Biter with one or two shots from far away, but reloads slowly and folds when anything gets close.',
    cost: { plastic: 100, power: 10 }, buildTime: 14, hp: 55, armor: 0, speed: 2.4, radius: 0.36, vision: 12,
    weapon: { shot: 'snipe', damage: 62, cooldown: 3, range: 12, targets: 'both', vsAir: 0.6, vsHeavy: 0.8, vsBuilding: 0.2 },
    vehicle: false, trainedAt: 'barracks', requires: ['depot'], requiresUpgrade: 'locker', hotkey: 'G',
  },
  gunner: {
    name: 'Rattler', plural: 'Rattlers', role: 'Machine gunner: holds the line',
    description: 'Drags a clattering drum gun on two legs. Mows down infantry and swarms, hardly scratches armour, and walks slowly.',
    cost: { plastic: 120, power: 0 }, buildTime: 13, hp: 105, armor: 0, speed: 2.1, radius: 0.4, vision: 9,
    weapon: { shot: 'mg', damage: 5, cooldown: 0.18, range: 7.2, vsHeavy: 0.6, vsBuilding: 0.5 },
    vehicle: false, trainedAt: 'barracks', requires: ['depot'], requiresUpgrade: 'locker', hotkey: 'V',
  },
  rocketeer: {
    name: 'Corker', plural: 'Corkers', role: 'Bazooka: cracks armour',
    description: 'Fires a champagne cork from a cardboard tube. Made for tanks, Crushers and helicopters. Wasted on single soldiers.',
    cost: { plastic: 110, power: 15 }, buildTime: 14, hp: 75, armor: 0, speed: 2.3, radius: 0.38, vision: 9,
    weapon: { shot: 'rocket', damage: 46, cooldown: 2.6, range: 8, projectileSpeed: 14, splash: 0.6, targets: 'both', vsAir: 1.4, vsHeavy: 1.7, vsLight: 0.45, vsBuilding: 1.5 },
    vehicle: false, trainedAt: 'barracks', requires: ['power'], requiresUpgrade: 'locker', hotkey: 'C',
  },
  thumper: {
    name: 'Thumper', plural: 'Thumpers', role: 'Mortar soldier: long-range shelling',
    description: 'Drops marbles into a tube and lets them rain down far away. Outranges every nest and tower, but cannot hit anything close by.',
    cost: { plastic: 130, power: 20 }, buildTime: 16, hp: 60, armor: 0, speed: 1.9, radius: 0.4, vision: 9,
    weapon: { shot: 'lob', damage: 34, cooldown: 3.6, range: 13, minRange: 5, splash: 1.9, projectileSpeed: 8.5, vsBuilding: 1.8, indirect: true },
    vehicle: false, trainedAt: 'barracks', requires: ['power'], requiresUpgrade: 'locker', hotkey: 'Z',
  },
  sweeper: {
    name: 'Sweeper', plural: 'Sweepers', role: 'Lays and clears mines',
    description: 'Walks ahead with a bottle-cap detector, finds hidden snap-cap mines and takes them apart. Carries four mines to lay. Unarmed.',
    cost: { plastic: 90, power: 0 }, buildTime: 11, hp: 85, armor: 0, speed: 2.6, radius: 0.36, vision: 8,
    weapon: null, mines: { max: 4, refill: 22 }, detects: 7,
    vehicle: false, trainedAt: 'barracks', requires: [], hotkey: 'X',
  },
  sprue: {
    name: 'Sergeant Sprue', plural: 'Sergeant Sprue', role: 'Hero: leads from the front',
    description: 'Tough as an uncut sprue. A fast, hard-hitting rifle, and every soldier near the Sergeant hits a quarter harder. Recovers out of a fight. Only one on the field.',
    cost: { plastic: 260, power: 0 }, buildTime: 30, hp: 520, armor: 2, speed: 2.9, radius: 0.42, vision: 10,
    weapon: { shot: 'rifle', damage: 21, cooldown: 0.5, range: 7, targets: 'both', vsAir: 0.6 }, hero: { regen: 5 }, rally: { radius: 6.5, damage: 1.25 },
    vehicle: false, trainedAt: 'hq', requires: ['barracks'], hotkey: 'Z',
  },
  dash: {
    name: 'Corporal Dash', plural: 'Corporal Dash', role: 'Hero: scout and sharpshooter',
    description: 'Runs faster than a Skater can follow, sees almost as far as a Lookout Tower, spots hidden mines and rarely misses. Only one on the field.',
    cost: { plastic: 240, power: 30 }, buildTime: 30, hp: 330, armor: 1, speed: 4.2, radius: 0.4, vision: 15,
    weapon: { shot: 'snipe', damage: 84, cooldown: 2.3, range: 12, targets: 'both', vsAir: 0.8, vsHeavy: 0.9, vsBuilding: 0.25 }, hero: { regen: 5 }, detects: 6,
    vehicle: false, trainedAt: 'hq', requires: ['barracks'], hotkey: 'X',
  },
  mold: {
    name: 'Lieutenant Mold', plural: 'Lieutenant Mold', role: 'Hero: demolition',
    description: 'Never without a bundle of corks. Heavy rockets for vehicles and walls, three mines in the backpack and a nose for those of others. Only one on the field.',
    cost: { plastic: 260, power: 40 }, buildTime: 30, hp: 450, armor: 2, speed: 2.6, radius: 0.42, vision: 10,
    weapon: { shot: 'rocket', damage: 60, cooldown: 2, range: 8.5, projectileSpeed: 14, splash: 1.4, targets: 'both', vsAir: 1.2, vsHeavy: 1.5, vsLight: 0.8, vsBuilding: 2.2 }, hero: { regen: 5 }, mines: { max: 3, refill: 30 }, detects: 6,
    vehicle: false, trainedAt: 'hq', requires: ['barracks'], hotkey: 'C',
  },
  antWorker: {
    name: 'Forager', plural: 'Foragers', role: 'Gathers food',
    description: 'Hauls crumbs back to the nest. Every load feeds the next raid.',
    cost: { plastic: 0, power: 0 }, buildTime: 6, hp: 32, armor: 0, speed: 2.4, radius: 0.36, vision: 6,
    weapon: { shot: 'bite', damage: 3, cooldown: 1, range: 0.8 }, carry: 6, gatherPerSecond: 2, vehicle: false, civilian: true, requires: [],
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
    airWeapon: { shot: 'spitUp', damage: 24, cooldown: 2.4, range: 8, projectileSpeed: 11, targets: 'air', windup: 1.3 },
  },
  antMajor: {
    name: 'Crusher', plural: 'Crushers', role: 'Armoured wall-breaker',
    description: 'A boulder with legs. Chews through barricades and shrugs off rifles. Bring Lobbers or a tank.',
    cost: { plastic: 0, power: 0 }, buildTime: 20, hp: 340, armor: 3, speed: 1.9, radius: 0.75, vision: 8,
    weapon: { shot: 'bite', damage: 30, cooldown: 1.5, range: 1.1, vsBuilding: 1.8 }, vehicle: false, requires: [],
  },
  antTunneler: {
    name: 'Tunneler', plural: 'Tunnelers', role: 'Digs under defences',
    description: 'Goes underground in front of your line and opens a Tunnel Exit behind it. Stop it on the way, or close the exit before everyone is out.',
    cost: { plastic: 0, power: 0 }, buildTime: 14, hp: 130, armor: 1, speed: 2.6, radius: 0.46, vision: 8,
    weapon: { shot: 'bite', damage: 12, cooldown: 1.1, range: 0.9 }, vehicle: false, requires: [],
  },
  antGuard: {
    name: 'Nest Guard', plural: 'Nest Guards', role: 'Shielded door keeper',
    description: 'Never strays from its entrance. The broad head plate stops almost everything from the front. Attack from the side, or lob rounds over it.',
    cost: { plastic: 0, power: 0 }, buildTime: 18, hp: 260, armor: 1, speed: 1.8, radius: 0.62, vision: 8,
    weapon: { shot: 'bite', damage: 22, cooldown: 1.3, range: 1 }, frontArmor: 0.2, turnRate: 1.5, vehicle: false, requires: [],
  },
  antWinged: {
    name: 'Winged Raider', plural: 'Winged Raiders', role: 'Flies over walls',
    description: 'Skips every barricade and goes for Haulers and lone units. A Sky Zapper or a Spring Half-Track brings it down; rifles only sting.',
    cost: { plastic: 0, power: 0 }, buildTime: 10, hp: 58, armor: 0, speed: 4.2, radius: 0.42, vision: 9,
    weapon: { shot: 'bite', damage: 8, cooldown: 0.9, range: 0.9, targets: 'both', vsBuilding: 0.5 }, air: 1.9, vehicle: false, requires: [],
  },
  antQueen: {
    name: 'Ant Queen', plural: 'Ant Queens', role: 'Strengthens the nest',
    description: 'While she stands at the entrance, every ant near her hits harder, shrugs off more and heals. She goes below once you hold the gate.',
    cost: { plastic: 0, power: 0 }, buildTime: 60, hp: 1400, armor: 4, speed: 1.1, radius: 0.95, vision: 10,
    weapon: { shot: 'bite', damage: 38, cooldown: 1.6, range: 1.3 }, vehicle: false, requires: [],
    aura: { radius: 11, damageTaken: 0.65, damageDealt: 1.25, regen: 2.5 },
  },
  antHollow: {
    name: 'Hollow Ant', plural: 'Hollow Ants', role: 'Gets up again in the dark',
    description: 'Pale, slow and silent, with something growing out of its back. Beaten in the dark, it gets up again. Beaten in the light of a Light Post or Flare Kite, or washed down by a Sprayer, Zapper or foam, it stays down.',
    cost: { plastic: 0, power: 0 }, buildTime: 9, hp: 84, armor: 0, speed: 1.9, radius: 0.44, vision: 9,
    weapon: { shot: 'bite', damage: 13, cooldown: 1.2, range: 0.9 }, vehicle: false, requires: [],
    rises: { after: 6.5, times: 2, hp: 0.6 },
  },
};

export const BUILDING_DEFS: Record<BuildingType, BuildingDef> = {
  hq: {
    name: 'Command Post', role: 'Headquarters', description: 'Trains Haulers, assembles Scrap Haulers and Toy Dozers, and accepts cargo. Lose every Command Post and the mission is over.',
    cost: { plastic: 300, power: 0 }, buildTime: 35, hp: 2400, armor: 2, size: 4, vision: 11,
    weapon: null, dropOff: true, trains: ['worker', 'scrapHauler', 'dozer', 'sprue', 'dash', 'mold'], requires: [], hotkey: 'H', constructible: true,
  },
  depot: {
    name: 'Depot', role: 'Drop-off point', description: 'Haulers and Scrap Haulers unload here. Place it next to broken toys to shorten the trip.',
    cost: { plastic: 100, power: 0 }, buildTime: 14, hp: 700, armor: 1, size: 3, vision: 8,
    weapon: null, dropOff: true, trains: [], requires: ['hq'], hotkey: 'E', constructible: true,
  },
  barracks: {
    name: 'Barracks', role: 'Trains infantry', description: 'Trains Troopers, Skaters and Patchers. A Specialist Locker adds Lobbers, Sprayers and other specialists.',
    cost: { plastic: 150, power: 0 }, buildTime: 20, hp: 950, armor: 1, size: 3, vision: 8,
    weapon: null, dropOff: false, trains: ['trooper', 'scout', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper'], requires: ['hq'], hotkey: 'B', constructible: true,
  },
  power: {
    name: 'Battery Station', role: 'Generates power', description: 'Produces power over time for advanced units and structures.',
    cost: { plastic: 120, power: 0 }, buildTime: 16, hp: 500, armor: 0, size: 2, vision: 6,
    weapon: null, dropOff: false, powerPerMinute: 40, trains: [], requires: ['hq'], hotkey: 'P', constructible: true,
  },
  workshop: {
    name: 'Workshop', role: 'Builds vehicles', description: 'Assembles Windup Tanks, Patch-Up Buggies and Spring Half-Tracks. The Gearworks refit adds four more vehicles.',
    cost: { plastic: 220, power: 40 }, buildTime: 28, hp: 1200, armor: 1, size: 4, vision: 8,
    weapon: null, dropOff: false, trains: ['tank', 'buggy', 'halftrack', 'helicopter', 'stickerLayer', 'popbot', 'mortar'], requires: ['barracks', 'power'], hotkey: 'K', constructible: true,
  },
  barricade: {
    name: 'Barricade', role: 'Blocks a path', description: 'Popsicle-stick wall. Drag to place several in a row, and tie the ends to a Lookout Tower.',
    cost: { plastic: 15, power: 0 }, buildTime: 3.5, hp: 300, armor: 2, size: 1, vision: 2,
    weapon: null, dropOff: false, trains: [], requires: [], hotkey: 'R', constructible: true,
  },
  gunnest: {
    name: 'Cap Gun Nest', role: 'Defensive emplacement', description: 'Rapid-fire emplacement. Holds a choke point against Biters. Ground targets only.',
    cost: { plastic: 120, power: 0 }, buildTime: 14, hp: 480, armor: 1, size: 2, vision: 9,
    weapon: { shot: 'mg', damage: 8, cooldown: 0.35, range: 8 }, dropOff: false, trains: [], requires: ['barracks'], hotkey: 'G', constructible: true,
  },
  zapper: {
    name: 'Zapper', role: 'Powered splash emplacement', description: 'Repurposed bug zapper. Arcs through whole groups on the ground. Can be refitted once: Arc Coil or Sky Zapper.',
    cost: { plastic: 160, power: 60 }, buildTime: 18, hp: 440, armor: 1, size: 2, vision: 9,
    weapon: { shot: 'zap', damage: 34, cooldown: 1.6, range: 7.5, splash: 2, vsHeavy: 1.5, cleans: true }, dropOff: false, trains: [], requires: ['power'], hotkey: 'Z', constructible: true,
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
  tower: {
    name: 'Lookout Tower', role: 'Far sight, light fire', description: 'Popsicle-stick tower that sees farther than anything else. Fits into a row of Barricades, so one line can watch and block. Fires at ground targets.',
    cost: { plastic: 90, power: 0 }, buildTime: 10, hp: 420, armor: 1, size: 1, vision: 15,
    weapon: { shot: 'rifle', damage: 7, cooldown: 0.75, range: 8.5 }, dropOff: false, trains: [], requires: ['barracks'], hotkey: 'T', constructible: true,
  },
  bunker: {
    name: 'Snap-Lid Bunker', role: 'Heavy all-round defence', description: 'Lunch-box fort with a gun behind every slit. Fires at four ground targets at once and takes a beating, but its reach is short. Made for narrow passages.',
    cost: { plastic: 230, power: 0 }, buildTime: 22, hp: 1300, armor: 3, size: 2, vision: 7,
    weapon: { shot: 'mg', damage: 9, cooldown: 0.4, range: 4.8, multi: 4 }, dropOff: false, trains: [], requires: ['barracks'], requiresUpgrade: 'annex', hotkey: 'N', constructible: true,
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
    name: 'Dirt Mound', role: 'Blocks a route', description: 'Packed dirt piled across the path. A Toy Dozer shovels it away; a tank cannon opens it too.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 700, armor: 4, size: 3, vision: 3,
    weapon: null, dropOff: false, trains: [], requires: [], constructible: false,
  },
  tunnel: {
    name: 'Tunnel Exit', role: 'Temporary way up', description: 'Ants climb out one by one. Destroy it or fill it in with a Toy Dozer before the last one is through.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 260, armor: 1, size: 2, vision: 5,
    weapon: null, dropOff: false, trains: [], requires: [], constructible: false,
  },
  sporecap: {
    name: 'Spore Cap', role: 'Source of Hollow Ants', description: 'Closed tight in the dark, when nothing gets through its skin. Under a Light Post or a Flare Kite it opens, and then it can be brought down.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 1500, armor: 1, size: 3, vision: 8,
    weapon: null, dropOff: false, trains: [], requires: [], constructible: false, opensInLight: true,
  },
  heartcap: {
    name: 'Heartcap', role: 'Root of the spores', description: 'Every Spore Cap in the garden hangs on its roots. No weapon we own gets through that skin. Something much bigger might.',
    cost: { plastic: 0, power: 0 }, buildTime: 1, hp: 9000, armor: 60, size: 5, vision: 10,
    weapon: null, dropOff: false, trains: [], requires: [], constructible: false, crushOnly: true,
  },
};

export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = {
  annex: {
    name: 'Toolbox Annex', role: 'Command Post upgrade 1', building: 'hq',
    description: 'Bolts a toolbox wing to the Command Post. Unlocks the Snap-Lid Bunker and the Gearworks refit for the Workshop.',
    cost: { plastic: 180, power: 0 }, time: 20, requires: [], hp: 400, hotkey: 'U',
  },
  mast: {
    name: 'Signal Mast', role: 'Command Post upgrade 2', building: 'hq',
    description: 'Raises a coat-hanger mast. Unlocks the Arc Coil and Sky Zapper refits and the support calls: Airmail Crate and Flare Kite.',
    cost: { plastic: 220, power: 60 }, time: 28, requires: ['power'], requiresUpgrade: 'annex', hp: 400, hotkey: 'U',
  },
  locker: {
    name: 'Specialist Locker', role: 'Barracks upgrade', building: 'barracks',
    description: 'Shelves full of odd equipment. Lets this and every other Barracks train Lobbers, Sprayers, Longshots, Rattlers, Corkers and Thumpers.',
    cost: { plastic: 80, power: 0 }, time: 12, requires: [], hp: 150, hotkey: 'U',
  },
  gearworks: {
    name: 'Gearworks', role: 'Workshop upgrade', building: 'workshop',
    description: 'A bench full of springs and cogs. Unlocks the Windup Helicopter, Sticker-Layer, Pop-Up Bot and Foam Mortar Cart.',
    cost: { plastic: 140, power: 50 }, time: 20, requires: [], requiresUpgrade: 'annex', hp: 200, hotkey: 'U',
  },
  arcCoil: {
    name: 'Arc Coil', role: 'Zapper refit: ground', building: 'zapper', renames: 'Arc Coil Zapper',
    description: 'A fatter coil. Hits ground ants much harder and over a wider area. Still cannot reach flying ants, and rules out the Sky Zapper refit.',
    cost: { plastic: 90, power: 40 }, time: 12, requires: [], requiresUpgrade: 'mast', excludes: ['skyZapper'], hp: 100, hotkey: 'U',
    weapon: { shot: 'zap', damage: 50, cooldown: 1.5, range: 8.2, splash: 2.4, vsHeavy: 1.5, cleans: true },
  },
  skyZapper: {
    name: 'Sky Zapper', role: 'Zapper refit: anti-air', building: 'zapper', renames: 'Sky Zapper',
    description: 'Turns the coil toward the sky. Brings down Winged Raiders from far away, but no longer fires at the ground. Rules out the Arc Coil refit.',
    cost: { plastic: 70, power: 30 }, time: 12, requires: [], requiresUpgrade: 'mast', excludes: ['arcCoil'], hp: 60, hotkey: 'Y',
    weapon: { shot: 'flak', damage: 42, cooldown: 1, range: 11, splash: 1.8, targets: 'air' },
  },
};

export const SUPPORT_DEFS: Record<SupportId, SupportDef> = {
  airmail: {
    name: 'Airmail Crate', role: 'Support call', description: 'Trades power for plastic: a crate with 160 plastic floats down next to the Command Post.',
    cost: { plastic: 0, power: 70 }, cooldown: 110, delay: 5, targeted: false, requiresUpgrade: 'mast', hotkey: 'T', plastic: 160,
  },
  flare: {
    name: 'Flare Kite', role: 'Support call', description: 'A glowing kite over any spot on the map shows what is there for a while.',
    cost: { plastic: 0, power: 25 }, cooldown: 45, delay: 1.5, targeted: true, requiresUpgrade: 'mast', hotkey: 'F', reveal: { radius: 13, seconds: 25 },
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
  batteryPack: { name: 'Battery Pack', resource: 'power', radius: 1.0, description: 'Still has some charge. Haulers and Scrap Haulers carry it home as power.' },
  crumbs: { name: 'Crumbs', resource: 'food', radius: 0.9, description: 'Ant food. Foragers will come for it.' },
};

export const PLAYER_BUILD_MENU: PlayerBuildingType[] = [
  'hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'tower', 'gunnest', 'bunker', 'zapper', 'lightpost',
];
/** Everything that belongs to the army, armed or not. */
export const COMBAT_UNITS: PlayerUnitType[] = [
  'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'buggy', 'halftrack', 'helicopter', 'stickerLayer', 'popbot', 'mortar',
  'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'sprue', 'dash', 'mold',
];
export const HEROES: PlayerUnitType[] = ['sprue', 'dash', 'mold'];
export const ANT_UNITS: AntUnitType[] = [
  'antWorker', 'antScout', 'antSoldier', 'antSpitter', 'antMajor', 'antTunneler', 'antGuard', 'antWinged', 'antQueen', 'antHollow',
];
export const ANT_BUILDINGS: AntBuildingType[] = ['nest', 'burrow', 'mound', 'tunnel', 'sporecap', 'heartcap'];
export const UPGRADES = Object.keys(UPGRADE_DEFS) as UpgradeId[];
export const SUPPORTS = Object.keys(SUPPORT_DEFS) as SupportId[];
export const MAX_QUEUE = 6;
/** What a snap-cap mine does. `reach` is how close a foot or a wheel has to come. */
export const MINE = {
  reach: 0.8,
  /** Seconds from laying it until it is live. */
  arm: 1.5,
  /** Seconds a Sweeper needs to lay one, and to take one apart. */
  lay: 1.4,
  sweep: 1.8,
  weapon: { shot: 'mine', damage: 115, cooldown: 1, range: 1, splash: 1.9, vsHeavy: 1.2, indirect: true, cleans: true } satisfies WeaponDef as WeaponDef,
} as const;
/** No more ants than this ever climb out of one Tunnel Exit. */
export const TUNNEL_GROUP = 7;
export const COVER_DAMAGE_MULTIPLIER = 0.6;
/** Reach of the light that keeps Hollow Ants down: Light Posts, and lamps standing on the map. */
export const LIGHT_RADIUS = 8;
/** Same for the headlight of an escorted machine, measured from a little way ahead of it. */
export const HEADLIGHT_RADIUS = 9;

export const isAntUnit = (t: UnitType): t is AntUnitType => (ANT_UNITS as UnitType[]).includes(t);
export const isAntBuilding = (t: BuildingType): t is AntBuildingType => (ANT_BUILDINGS as BuildingType[]).includes(t);

/** The armies against the player, each with its own three heroes in the same three moulds. */
export const ARMIES: Record<RivalId, { name: string; leader: string; heroes: Partial<Record<UnitType, string>> }> = {
  tan: { name: 'Tan', leader: 'Colonel Umber', heroes: { sprue: 'Sergeant Rust', dash: 'Corporal Burr', mold: 'Lieutenant Flash' } },
  blue: { name: 'Blue', leader: 'Brigadier Cobalt', heroes: { sprue: 'Sergeant Rivet', dash: 'Corporal Skiff', mold: 'Lieutenant Frost' } },
  red: { name: 'Red', leader: 'Major Madder', heroes: { sprue: 'Sergeant Brick', dash: 'Corporal Cinder', mold: 'Lieutenant Flint' } },
};
/** What a unit is called, depending on whose it is. */
export const unitName = (type: UnitType, faction: Faction): string => (isRival(faction) ? ARMIES[faction].heroes[type] : undefined) ?? UNIT_DEFS[type].name;

/** What a building is called right now, including refits. */
export function buildingName(b: { type: BuildingType; upgrades?: readonly UpgradeId[] }): string {
  for (const id of b.upgrades ?? []) if (UPGRADE_DEFS[id].renames) return UPGRADE_DEFS[id].renames!;
  return BUILDING_DEFS[b.type].name;
}
/** The weapon a building fires right now, including refits. */
export function buildingWeapon(b: { type: BuildingType; upgrades?: readonly UpgradeId[] }): WeaponDef | null {
  for (const id of b.upgrades ?? []) if (UPGRADE_DEFS[id].weapon) return UPGRADE_DEFS[id].weapon!;
  return BUILDING_DEFS[b.type].weapon;
}
/** Can this weapon reach something that flies (or not)? */
export function canReach(weapon: WeaponDef, flying: boolean): boolean {
  const t = weapon.targets ?? 'ground';
  return t === 'both' || (t === 'air') === flying;
}

export const SPEAKERS = {
  command: 'Colonel Resin',
  engineer: 'Sergeant Sprue',
  scout: 'Corporal Dash',
  field: 'Lieutenant Mold',
  rival: ARMIES.tan.leader,
  blue: ARMIES.blue.leader,
  red: ARMIES.red.leader,
  unknown: 'Unknown sender',
} as const;
