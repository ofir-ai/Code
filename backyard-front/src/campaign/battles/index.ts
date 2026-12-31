import { PLAYER_BUILD_MENU, SUPPORTS, UPGRADES } from '../../shared/catalog';
import type { AntColonyDef, BuildingSpawn, CommanderLevel, MissionDef, NodeSpawn, UnitSpawn } from '../../shared/mission';
import type { BattleSetup, BattleStock, WildAnts } from '../../shared/play';
import type { PlayerUnitType, SideId, Vec2 } from '../../shared/types';
import { FIELDS, HQ_SIZE, turn, type BattleField } from './fields';

export { FIELDS, type BattleField } from './fields';

export type { BattleSetup, BattleStock, WildAnts } from '../../shared/play';

export const DEFAULT_BATTLE: BattleSetup = { field: 'croquet', level: 'normal', stock: 'standard', ants: 'few' };

export const STOCKS: Record<BattleStock, { name: string; text: string; plastic: number; power: number; haulers: number }> = {
  lean: { name: 'Lean', text: '200 plastic', plastic: 200, power: 0, haulers: 4 },
  standard: { name: 'Standard', text: '400 plastic, 50 power', plastic: 400, power: 50, haulers: 5 },
  rich: { name: 'Rich', text: '1400 plastic, 300 power', plastic: 1400, power: 300, haulers: 8 },
};

/** Everything a side can train. */
export const ROSTER: PlayerUnitType[] = [
  'worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper',
  'scrapHauler', 'dozer', 'buggy', 'tank', 'halftrack', 'mortar', 'helicopter', 'stickerLayer', 'popbot', 'sprue', 'dash', 'mold',
];

const CROWD = 60;

/** Keeps only what a menu could have produced; anything else falls back. */
export function readSetup(raw: unknown): BattleSetup {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, from: readonly T[], d: T): T => (from.includes(v as T) ? (v as T) : d);
  return {
    field: pick(r.field, FIELDS.map((f) => f.id), DEFAULT_BATTLE.field),
    level: pick(r.level, ['easy', 'normal', 'hard'], DEFAULT_BATTLE.level),
    stock: pick(r.stock, ['lean', 'standard', 'rich'], DEFAULT_BATTLE.stock),
    ants: pick(r.ants, ['none', 'few', 'many'], DEFAULT_BATTLE.ants),
  };
}

export const fieldOf = (setup: Pick<BattleSetup, 'field'>): BattleField => FIELDS.find((f) => f.id === setup.field) ?? FIELDS[0];

function colony(f: BattleField, ants: WildAnts): Pick<AntColonyDef, 'waves'> & Partial<AntColonyDef> {
  if (ants === 'none') return { waves: [] };
  if (ants === 'few') return { waves: [], foragersPerNest: 2, garrison: { antSoldier: 3, antSpitter: 1 } };
  return {
    waves: [], foragersPerNest: 3, garrison: { antSoldier: 4, antSpitter: 2 }, scoutInterval: 90, scoutRoutes: f.scouts,
    raids: { firstAt: 200, interval: 110, size: 4, growth: 0.7, maxSize: 11, mix: ['antSoldier', 'antSoldier', 'antSpitter'] },
  };
}

/** The army of the south-west corner as written; the other one is the same, turned around. */
function camp(f: BattleField, stock: BattleStock, corner: 0 | 1, faction: SideId): { units: UnitSpawn[]; buildings: BuildingSpawn[]; centre: Vec2 } {
  const { width: w, height: h } = f.map;
  const cx = f.base.tx + HQ_SIZE / 2, cy = f.base.ty + HQ_SIZE / 2;
  const put = (x: number, y: number): Vec2 => (corner ? turn(w, h, { x, y }) : { x, y });
  const facing = corner ? 2.4 + Math.PI : -0.75;
  const units: UnitSpawn[] = [];
  for (let i = 0; i < STOCKS[stock].haulers; i++) units.push({ unit: 'worker', faction, ...put(cx - 2.4 + (i % 4) * 1.6, cy + 3.4 + Math.floor(i / 4) * 1.5) });
  for (let i = 0; i < 3; i++) units.push({ unit: 'trooper', faction, ...put(cx + 3.6 + i * 1.3, cy - 2 + i * 1.1), facing });
  units.push({ unit: 'scout', faction, ...put(cx + 3.8, cy + 1.6), facing });
  const tx = corner ? w - f.base.tx - HQ_SIZE : f.base.tx, ty = corner ? h - f.base.ty - HQ_SIZE : f.base.ty;
  return { units, buildings: [{ building: 'hq', faction, tx, ty, tag: faction === 'tan' ? 'rival-post' : 'post' }], centre: { x: tx + HQ_SIZE / 2, y: ty + HQ_SIZE / 2 } };
}

const LEVEL_NAMES: Record<CommanderLevel, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

/**
 * A battle as an ordinary mission. `seat` is the corner whoever sits at this
 * screen plays from: in a battle between two people both run the same battle,
 * and each of them sees their own army as the green one.
 */
export function battleMission(setup: BattleSetup, foe: 'computer' | 'person' = 'computer', seat: SideId = 'player'): MissionDef {
  const f = fieldOf(setup);
  const index = FIELDS.indexOf(f);
  // The order of everything on the map must not depend on the seat.
  const first = camp(f, setup.stock, 0, seat === 'player' ? 'player' : 'tan');
  const second = camp(f, setup.stock, 1, seat === 'player' ? 'tan' : 'player');
  const mine = seat === 'player' ? first : second;
  const theirs = seat === 'player' ? second : first;
  const stock = STOCKS[setup.stock];
  const crumbs: NodeSpawn[] = [];
  const nests: BuildingSpawn[] = [];
  if (setup.ants !== 'none')
    for (const b of f.wild) {
      nests.push({ building: 'burrow', tx: b.tx, ty: b.ty, tag: 'wild' });
      const inward = { x: b.tx + 1.5 < f.map.width / 2 ? 5.5 : -2.5, y: b.ty + 1.5 < f.map.height / 2 ? 4 : -1 };
      crumbs.push({ node: 'crumbs', x: b.tx + inward.x, y: b.ty + inward.y, amount: 400 });
    }
  const rival = foe === 'person' ? 'the other player' : 'the Tan army';
  return {
    id: 101 + index,
    mode: foe === 'person' ? 'versus' : 'battle',
    title: f.name,
    focus: foe === 'person' ? 'Battle for two' : `Battle, ${LEVEL_NAMES[setup.level]} commander`,
    briefing: {
      situation: `${f.text} Two armies, one floor. The Tan army wants all of it.`,
      orders: ['Build up your base and your army.', 'Take the supply points and keep them.', `Destroy every Command Post of ${rival}.`],
      advice: ['A supply point pays plastic for as long as you hold it.', 'You see nothing of their base until somebody goes and looks. Send a Scout early.'],
    },
    debrief: foe === 'person'
      ? 'Their last Command Post is a heap of plastic. Shake hands: both armies go back into the same box.'
      : 'The last Tan Command Post is a heap of plastic. Colonel Resin has had it swept into a box marked "spare parts".',
    map: f.map,
    rules: { buildings: [...PLAYER_BUILD_MENU], units: ROSTER, upgrades: [...UPGRADES], support: [...SUPPORTS], unitCap: CROWD, lighting: f.lighting },
    start: {
      plastic: stock.plastic,
      power: stock.power,
      camera: mine.centre,
      units: [...first.units, ...second.units],
      buildings: [...first.buildings, ...second.buildings, ...nests],
      nodes: [...f.nodes.map((n) => ({ ...n })), ...crumbs],
    },
    zones: f.zones,
    tan: { plastic: stock.plastic, power: stock.power, ...(foe === 'computer' && { commander: { level: setup.level } }) },
    ants: colony(f, setup.ants),
    objectives: [
      { id: 'conquer', kind: 'conquer', text: 'Destroy every Tan Command Post', hint: 'They started in the opposite corner. A Command Post that is still being built does not save them, nor you.', markers: [theirs.centre] },
    ],
    fail: [{ kind: 'noHq', finished: true, reason: 'Your last Command Post is gone.' }],
    triggers: [
      { id: 'hello', when: { kind: 'time', at: 3 }, do: [{ kind: 'message', speaker: 'command', text: 'Same box, wrong colour. Build fast, hold the supply points, and do not let them settle in.' }] },
    ],
    parTime: 1200,
  };
}
