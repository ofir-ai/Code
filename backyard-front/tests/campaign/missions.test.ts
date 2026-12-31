import { describe, expect, it } from 'vitest';
import { millionBattle } from '../../src/campaign/battles/million';
import { MISSIONS, missionsOf } from '../../src/campaign/missions';
import { createSession } from '../../src/app/session';
import { ANT_BUILDINGS, BUILDING_DEFS, NODE_DEFS, SPEAKERS, SUPPORTS, SUPPORT_DEFS, TUNNEL_GROUP, UNIT_DEFS, UPGRADES, UPGRADE_DEFS, isAntUnit } from '../../src/shared/catalog';
import type { BuildingSpawn, MissionDef, ObjectiveDef, TriggerAction, TriggerCondition, UnitSpawn } from '../../src/shared/mission';
import { CAMPAIGNS } from '../../src/shared/campaign';
import { FOG_HIDDEN, type AntUnitType, type BuildingType, type UnitType, type UpgradeId, type Vec2 } from '../../src/shared/types';
import { distanceNear, fits, flood, inspectMap, standable, unitRadius } from './mapcheck';

/** The campaign against the colony, and the one against the Tan army. */
const ANTS = missionsOf('ants');
const FRONT = missionsOf('tan');

const TITLES = [
  'Sandbox Outpost', 'Beneath the Flowerpot', 'Stepping Stones', 'The Garden Hose', 'Block Fort', 'Under the Bench', 'Tall Grass', 'Sprinkler Surge',
  'Compost Corner', 'The Rescue Run', 'Planter Pass', 'Backyard After Dark', 'The Anthill', 'The Long Siege', 'The Nest Gate',
  'Do Not Wake Them', 'Mowing Day', 'The Dark Below', 'The Quiet Colony', 'The Last Light',
  'Wrong Colour', 'Mind Your Step', 'Breakfast War', 'The Late Show', 'One Toy Box',
];
const FRONT_TITLES = [
  'Half a Toy Box', 'The Clothesline', 'Marble Run', 'The Porch Light', 'The Shoebox', 'Driveway',
  'Paddling Pool', 'Lights Out', 'Ant Road', 'Sandcastle', 'Moving Day', 'The Other Half',
];

const actions = (m: MissionDef): TriggerAction[] => m.triggers.flatMap((t) => t.do);
const allUnits = (m: MissionDef): UnitSpawn[] => [...m.start.units, ...actions(m).flatMap((a) => (a.kind === 'spawnUnits' ? a.units : []))];
const allBuildings = (m: MissionDef): BuildingSpawn[] => [...m.start.buildings, ...actions(m).flatMap((a) => (a.kind === 'spawnBuildings' ? a.buildings : []))];
const isPlayerUnit = (u: UnitSpawn) => (u.faction ?? 'player') === 'player' && !isAntUnit(u.unit) && !u.stranded;
const hqOf = (m: MissionDef) => m.start.buildings.find((b) => b.building === 'hq' && (b.faction ?? 'player') === 'player');
const conditions = (c: TriggerCondition): TriggerCondition[] => (c.kind === 'all' || c.kind === 'any' ? [c, ...c.of.flatMap(conditions)] : [c]);

/** Every string the player can read. */
function texts(m: MissionDef): string[] {
  return [
    m.title, m.focus, m.debrief, m.briefing.situation, ...m.briefing.orders, ...m.briefing.advice,
    ...m.objectives.flatMap((o) => [o.text, o.hint ?? 'x']), ...m.fail.map((f) => f.reason), ...m.zones.map((z) => z.label),
    ...m.ants.waves.map((w) => w.label), ...actions(m).flatMap((a) => (a.kind === 'message' ? [a.text] : [])), ...(m.tips ?? []).map((t) => t.text),
  ];
}

describe('campaign', () => {
  it('has all missions in order with their titles', () => {
    for (const c of CAMPAIGNS) expect(missionsOf(c.id).map((m) => m.id)).toEqual(Array.from({ length: c.count }, (_, i) => c.first + i));
    expect(ANTS.map((m) => m.title)).toEqual(TITLES);
    expect(FRONT.map((m) => m.title)).toEqual(FRONT_TITLES);
    expect(MISSIONS).toHaveLength(ANTS.length + FRONT.length);
  });

  it('uses a different layout every time', () => {
    const shape = (m: MissionDef) => JSON.stringify([m.map.patches, m.map.props.filter((p) => p.kind !== 'clover'), m.map.hoses]);
    expect(new Set(MISSIONS.map(shape)).size).toBe(MISSIONS.length);
  });
});

const swarm = (m: MissionDef): Partial<Record<AntUnitType, number>>[] => [...m.ants.waves.map((v) => v.units), m.ants.garrison ?? {}, Object.fromEntries((m.ants.raids?.mix ?? []).map((u) => [u, 1]))];

describe('the later roster', () => {
  const firstWith = (test: (m: MissionDef) => boolean): number => ANTS.find(test)?.id ?? 99;
  const meets = (m: MissionDef, u: UnitType) => m.rules.units.some((x) => x === u) || allUnits(m).some((x) => x.unit === u) || swarm(m).some((s) => u in s);

  it('leaves the first two missions and the hose convoy as they were', () => {
    for (const id of [1, 2, 4]) {
      const m = ANTS[id - 1];
      expect(m.rules.upgrades ?? [], m.title).toEqual([]);
      expect(m.rules.buildings.some((b) => b === 'tower' || b === 'bunker')).toBe(false);
    }
  });

  it('introduces every addition somewhere, at most a few at a time', () => {
    const units: UnitType[] = ['scrapHauler', 'dozer', 'buggy', 'halftrack', 'helicopter', 'stickerLayer', 'popbot', 'mortar', 'antTunneler', 'antGuard', 'antWinged', 'antQueen', 'antHollow'];
    const debut: Record<number, string[]> = {};
    const note = (what: string, id: number) => (expect(id, `${what} never appears`).toBeLessThanOrEqual(ANTS.length), (debut[id] ??= []).push(what));
    for (const u of units) note(u, firstWith((m) => meets(m, u)));
    const soldiers: UnitType[] = ['marksman', 'gunner', 'rocketeer', 'thumper', 'sweeper', 'sprue', 'dash', 'mold'];
    for (const u of soldiers) expect(firstWith((m) => meets(m, u)), u).toBeGreaterThan(20), note(u, firstWith((m) => meets(m, u)));
    for (const b of ['tower', 'bunker'] as BuildingType[]) note(b, firstWith((m) => (m.rules.buildings as BuildingType[]).includes(b)));
    for (const u of UPGRADES) note(u, firstWith((m) => !!m.rules.upgrades?.includes(u)));
    for (const s of SUPPORTS) note(s, firstWith((m) => !!m.rules.support?.includes(s)));
    for (const [id, list] of Object.entries(debut)) expect(list.length, `mission ${id}: ${list.join()}`).toBeLessThanOrEqual(6);
    expect(Object.keys(debut).length).toBeGreaterThanOrEqual(10);
  });

  it('keeps the Queen for the nest gate and Nest Guards out of the attacks', () => {
    for (const m of ANTS) {
      for (const s of swarm(m)) expect('antQueen' in s, m.title).toBe(false);
      for (const v of m.ants.waves) expect('antGuard' in v.units, m.title).toBe(false);
      expect(allUnits(m).some((u) => u.unit === 'antQueen')).toBe(m.id === 15);
    }
    const queen = allUnits(ANTS[14]).find((u) => u.unit === 'antQueen')!;
    expect(queen.auraUntilZone).toBe('gate');
    // She must not block the capture by standing in the circle.
    const gate = ANTS[14].zones.find((z) => z.id === 'gate')!;
    expect(Math.hypot(queen.x - gate.x, queen.y - gate.y)).toBeGreaterThan(gate.radius + 1);
  });

  it('offers an answer to flying ants before their first major attack', () => {
    const first = ANTS.find((m) => m.ants.waves.some((v) => v.major && Object.keys(v.units).every((u) => u === 'antWinged')))!;
    expect(first.id).toBe(12);
    expect(first.objectives.some((o) => o.kind === 'upgrade' && o.upgrade === 'skyZapper' && !o.optional)).toBe(true);
    expect(firstWith((m) => meets(m, 'halftrack'))).toBeLessThan(first.id);
    for (const m of ANTS) if (swarm(m).some((s) => 'antWinged' in s)) expect(meets(m, 'halftrack'), m.title).toBe(true);
  });

  it('lets the player earn the help of a neutral colony in one mission', () => {
    const hosts = ANTS.filter((m) => m.objectives.some((o) => o.kind === 'protect'));
    expect(hosts.map((m) => m.id)).toEqual([9]);
    const help = actions(hosts[0]).flatMap((a) => (a.kind === 'spawnUnits' ? a.units : [])).filter((u) => isAntUnit(u.unit));
    expect(help.length).toBeGreaterThan(0);
    for (const u of help) expect(u).toMatchObject({ faction: 'ally', leaveAfter: expect.any(Number) });
  });
});

describe('missions 16 to 20', () => {
  const [shed, mowing, below, quiet, last] = ANTS.slice(15, 20);

  it('play five different ways', () => {
    expect(shed.objectives.some((o) => o.kind === 'quiet')).toBe(true);
    expect(mowing.hazards!.length).toBe(5);
    expect(mowing.objectives.some((o) => o.kind === 'crush')).toBe(true);
    expect(below.map.base).toBe('earth');
    expect(below.fail.some((f) => f.kind === 'timeout' && f.after)).toBe(true);
    expect(quiet.objectives.filter((o) => o.kind === 'destroy' && !o.optional)).toHaveLength(3);
    expect(last.objectives.some((o) => o.kind === 'drive')).toBe(true);
    // Two of them come without a base.
    expect(ANTS.slice(15, 20).filter((m) => !hqOf(m)).map((m) => m.id)).toEqual([16, 18]);
  });

  it('give the player something that keeps Hollow Ants down wherever they appear', () => {
    for (const m of MISSIONS) {
      if (!swarm(m).some((s) => 'antHollow' in s) && !allUnits(m).some((u) => u.unit === 'antHollow')) continue;
      expect(m.map.props.filter((p) => p.kind === 'lantern').length, m.title).toBeGreaterThan(0);
      expect(allUnits(m).some((u) => u.unit === 'sprayer' && isPlayerUnit(u)), m.title).toBe(true);
      if (hqOf(m)) for (const b of ['lightpost', 'zapper']) expect(m.rules.buildings, m.title).toContain(b);
    }
  });

  it('leave the lanes of all machines free of anything they could not drive over', () => {
    for (const m of [mowing, last, ANTS[23]]) {
      const { blocked } = inspectMap(m).terrain;
      for (const path of m.hazards!.flatMap((h) => [h.path, h.again ?? []])) {
        for (let i = 1; i < path.length; i++) {
          const [a, b] = [path[i - 1], path[i]];
          const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
          for (let s = 0; s <= n; s++) {
            const x = Math.floor(a.x + ((b.x - a.x) * s) / n), y = Math.floor(a.y + ((b.y - a.y) * s) / n);
            for (const [i2, j2] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
              const tx = x + i2, ty = y + j2;
              if (tx < 1 || ty < 1 || tx >= m.map.width - 1 || ty >= m.map.height - 1) continue;
              expect(blocked[ty * m.map.width + tx], `${m.title}: ${tx},${ty}`).toBe(0);
            }
          }
        }
      }
    }
  });
});

describe('missions 21 to 25', () => {
  const house = ANTS.slice(20);
  const [colour, step, breakfast, show, box] = house;

  it('are all about the Tan army, and nothing before them is', () => {
    expect(house.every((m) => m.tan && allUnits(m).some((u) => u.faction === 'tan'))).toBe(true);
    expect(ANTS.slice(0, 20).some((m) => m.tan)).toBe(false);
  });

  it('play five different ways', () => {
    expect(colour.objectives.map((o) => o.kind)).toEqual(expect.arrayContaining(['upgrade', 'capture', 'conquer']));
    expect(step.start.mines!.length).toBeGreaterThan(30);
    expect(step.objectives.some((o) => o.kind === 'escort')).toBe(true);
    expect(breakfast.tan!.commander!.style).toBe('full');
    expect(breakfast.start.buildings.filter((b) => b.faction === 'tan' && b.building === 'hq')).toHaveLength(2);
    expect(breakfast.start.buildings.some((b) => b.building === 'burrow')).toBe(true);
    expect(show.hazards!.map((h) => h.kind)).toEqual(['vacuum']);
    expect(show.start.units.filter((u) => u.tag === 'hero').map((u) => u.unit)).toEqual(['sprue', 'dash', 'mold']);
    expect(box.start.buildings.filter((b) => b.faction === 'tan' && b.building === 'hq')).toHaveLength(3);
    expect(house.filter((m) => !hqOf(m)).map((m) => m.id)).toEqual([22, 24]);
  });

  it('leave the garden for the house', () => {
    expect(new Set(house.map((m) => m.map.base)).size).toBeGreaterThanOrEqual(4);
    expect(house.slice(1).every((m) => ['lounge', 'kitchen', 'playroom'].includes(m.map.backdrop))).toBe(true);
  });

  it('never bury a mine under the feet of those who start there, and always send somebody who can see it', () => {
    for (const m of [...house, ...FRONT]) {
      if (!m.start.mines) continue;
      const { blocked } = inspectMap(m).terrain;
      const ours = m.start.units.filter(isPlayerUnit);
      for (const x of m.start.mines) {
        expect(blocked[Math.floor(x.y) * m.map.width + Math.floor(x.x)], `${m.title}: mine at ${x.x},${x.y}`).toBe(0);
        for (const u of ours) if (!u.stranded) expect(Math.hypot(u.x - x.x, u.y - x.y), `${m.title}: ${u.unit}`).toBeGreaterThan(5);
      }
      expect(ours.some((u) => UNIT_DEFS[u.unit].detects), m.title).toBe(true);
    }
  });
});

describe('the Tan front', () => {
  const [box, line, marbles, porch, shoebox, drive, pool, lights, road, castle, moving, half] = FRONT;
  const tan = (m: MissionDef) => allUnits(m).filter((u) => u.faction === 'tan').reduce((n, u) => n + (u.count ?? 1), 0);
  const hostile = (m: MissionDef) => allUnits(m).some((u) => isAntUnit(u.unit) && (u.faction ?? 'ants') === 'ants') || allBuildings(m).some((b) => b.building === 'burrow' && !b.faction);

  it('is fought against soldiers in every mission, never against waves of ants', () => {
    for (const m of FRONT) {
      expect(m.tan, m.title).toBeDefined();
      expect(tan(m), m.title).toBeGreaterThan(m.tan!.commander ? 3 : 9);
      expect(m.ants.waves, m.title).toEqual([]);
      // What has to be done never concerns the ants.
      for (const o of m.objectives) if (!o.optional && o.kind === 'destroy') expect(allBuildings(m).some((b) => b.tag === o.tag && b.faction !== 'tan'), m.title).toBe(false);
    }
  });

  it('has ants going about their business in the background of every mission', () => {
    for (const m of FRONT) {
      const calm = m.start.units.filter((u) => u.faction === 'neutral' && isAntUnit(u.unit)).length > 0;
      expect(calm || hostile(m), m.title).toBe(true);
      if (calm) expect(m.start.nodes.filter((n) => n.node === 'crumbs').length, m.title).toBeGreaterThan(0);
    }
    // Only where two armies want the same spot do they bite.
    expect(FRONT.filter(hostile)).toEqual([marbles, road]);
  });

  it('plays differently from one mission to the next', () => {
    expect(box.tips!.length).toBeGreaterThan(6);
    expect(line.tan!.commander!.style).toBe('garrison');
    expect(marbles.objectives.some((o) => o.kind === 'hold')).toBe(true);
    expect([porch.rules.lighting, porch.rules.eerie, porch.objectives.some((o) => o.kind === 'survive')]).toEqual(['night', true, true]);
    expect(shoebox.start.units.filter((u) => u.tag === 'hero').map((u) => u.unit)).toEqual(['sprue', 'dash', 'mold']);
    expect(drive.objectives.some((o) => o.kind === 'train' && o.unit === 'tank')).toBe(true);
    expect(actions(pool).filter((a) => a.kind === 'water')).toHaveLength(2);
    expect(lights.objectives.some((o) => o.kind === 'quiet')).toBe(true);
    expect(lights.start.units.filter((u) => u.asleep).reduce((n, u) => n + (u.count ?? 1), 0)).toBeGreaterThan(30);
    expect(road.tan!.commander!.style).toBe('full');
    expect(castle.fail.some((f) => f.kind === 'buildingLost')).toBe(true);
    expect(moving.fail.some((f) => f.kind === 'escaped')).toBe(true);
    expect(half.start.buildings.filter((b) => b.faction === 'tan' && b.building === 'hq')).toHaveLength(3);
    expect(FRONT.filter((m) => !hqOf(m))).toEqual([shoebox, lights]);
  });

  it('adds a few soldiers and machines at a time', () => {
    let known = new Set<string>();
    for (const m of FRONT) {
      if (!m.rules.units.length) continue;
      const now = new Set<string>([...m.rules.units, ...m.rules.buildings]);
      expect([...now].filter((x) => !known.has(x)).length, m.title).toBeLessThanOrEqual(8);
      known = new Set([...known, ...now]);
    }
  });
});

/** The stage outside the campaigns has to stand up to the same checks. */
describe.each([...MISSIONS, millionBattle].map((m) => [`${m.id} ${m.title}`, m] as const))('mission %s', (_name, m) => {
  const check = inspectMap(m);
  const { width: w, height: h } = m.map;
  const walkers = standable(check.cleared, w, h, 0.4);
  const vehicles = standable(check.cleared, w, h, 0.85);
  const home: Vec2 = m.start.units.filter(isPlayerUnit).map((u) => ({ x: u.x, y: u.y }))[0] ?? m.start.camera;
  const reach = flood(walkers, w, h, home);
  const near = (p: Vec2, r: number) => distanceNear(reach, w, h, p, r);

  it('has a sensible size and complete, plain-English text', () => {
    for (const side of [w, h]) expect(side).toBeGreaterThanOrEqual(56), expect(side).toBeLessThanOrEqual(128);
    for (const t of texts(m)) {
      expect(t.trim()).not.toBe('');
      expect(t, t).toMatch(/^[\x20-\x7E\u2018\u2019\u201C\u201D]*$/);
    }
    expect(m.briefing.orders.length).toBeGreaterThan(0);
    expect(m.briefing.advice.length).toBeGreaterThan(0);
    // The player sees names, never type ids.
    const ids = [...Object.keys(UNIT_DEFS), ...Object.keys(BUILDING_DEFS)].concat([...UPGRADES, ...SUPPORTS]).filter((k) => /[A-Z]|^hq$|gunnest|lightpost|popbot/.test(k));
    for (const t of texts(m)) for (const id of ids) expect(t.includes(id), `"${t}" contains ${id}`).toBe(false);
    expect(m.parTime).toBeGreaterThan(120);
  });

  it('has unique ids and only valid references', () => {
    const unique = (ids: string[]) => expect(new Set(ids).size, ids.join()).toBe(ids.length);
    unique(m.objectives.map((o) => o.id));
    unique(m.zones.map((z) => z.id));
    unique(m.ants.waves.map((v) => v.id));
    unique(m.triggers.map((t) => t.id));
    unique((m.tips ?? []).map((t) => t.id));

    const zones = new Set(m.zones.map((z) => z.id));
    const waves = new Set(m.ants.waves.map((v) => v.id));
    const objectives = new Set(m.objectives.map((o) => o.id));
    const tags = new Map<string, number>();
    for (const u of allUnits(m)) if (u.tag) tags.set(u.tag, (tags.get(u.tag) ?? 0) + (u.count ?? 1));
    for (const b of allBuildings(m)) if (b.tag) tags.set(b.tag, (tags.get(b.tag) ?? 0) + 1);
    const zone = (id: string) => expect(zones.has(id), `zone ${id}`).toBe(true);
    const tag = (id: string, count = 1) => expect(tags.get(id) ?? 0, `tag ${id}`).toBeGreaterThanOrEqual(count);
    const wave = (id: string) => expect(waves.has(id), `wave ${id}`).toBe(true);
    const objective = (id: string) => expect(objectives.has(id), `objective ${id}`).toBe(true);
    const hazards = new Set((m.hazards ?? []).map((x) => x.id));
    const hazard = (id: string) => expect(hazards.has(id), `machine ${id}`).toBe(true);
    unique((m.hazards ?? []).map((x) => x.id));

    const visit = (o: ObjectiveDef) => {
      o.after?.forEach(objective);
      if ('zone' in o && o.zone) o.kind === 'collect' && tags.has(o.zone) ? tag(o.zone) : zone(o.zone);
      if ('zones' in o) o.zones.forEach(zone);
      if (o.kind === 'defeatWaves') o.waves.forEach(wave);
      if (o.kind === 'destroy' || o.kind === 'escort' || o.kind === 'rescue') tag(o.tag, o.count);
      if (o.kind === 'reach' && o.tag) tag(o.tag, o.count);
      if (o.kind === 'build') expect(m.rules.buildings).toContain(o.building);
      if (o.kind === 'train' && o.unit !== 'combat') expect(m.rules.units).toContain(o.unit);
      if (o.kind === 'upgrade') expect(m.rules.upgrades).toContain(o.upgrade);
      if (o.kind === 'protect' || o.kind === 'quiet') tag(o.tag, o.kind === 'protect' ? o.minAlive : 1);
      if (o.kind === 'quiet') objective(o.until);
      if (o.kind === 'drive') hazard(o.hazard);
      if (o.kind === 'crush') expect(hazards.size).toBeGreaterThan(0);
      if (o.kind === 'script') expect(actions(m).some((a) => a.kind === 'completeObjective' && a.id === o.id)).toBe(true);
    };
    m.objectives.forEach(visit);
    for (const f of m.fail) {
      if (f.kind === 'tagLost') tag(f.tag, f.minAlive);
      if (f.kind === 'buildingLost') tag(f.tag);
      if (f.kind === 'zoneLost') f.zones.forEach(zone);
      if (f.kind === 'timeout' && f.after) objective(f.after);
    }
    const conds = [...m.triggers.map((t) => t.when), ...(m.tips ?? []).flatMap((t) => [t.when, t.until])].flatMap((c) =>
      c && c.kind !== 'uiEvent' && c.kind !== 'seconds' ? conditions(c) : [],
    );
    for (const c of conds) {
      if ('zone' in c) zone(c.zone);
      if (c.kind === 'objective' || c.kind === 'objectiveFailed') objective(c.id);
      if (c.kind === 'waveDefeated') wave(c.wave);
      if (c.kind === 'destroyed' || c.kind === 'rescued' || c.kind === 'awake') tag(c.tag);
      if (c.kind === 'hazardAt') hazard(c.hazard);
      if (c.kind === 'zoneEntered' && c.tag) tag(c.tag);
    }
    for (const a of actions(m)) {
      if (a.kind === 'startWave') wave(a.wave);
      if (a.kind === 'completeObjective') objective(a.id);
      if (a.kind === 'convertTag' || a.kind === 'wake') tag(a.tag);
      if (a.kind === 'startHazard') hazard(a.hazard);
      if (a.kind === 'zoneVisible') zone(a.zone);
      if (a.kind === 'message') expect(Object.keys(SPEAKERS)).toContain(a.speaker);
    }
    for (const v of m.ants.waves) {
      if (v.requiresTag) tag(v.requiresTag);
      if (typeof v.target === 'object' && 'tag' in v.target) tag(v.target.tag);
      if (typeof v.target === 'object' && 'hazard' in v.target) hazard(v.target.hazard);
      // Something has to start every wave: the clock or the script.
      expect(v.at !== undefined || actions(m).some((a) => a.kind === 'startWave' && a.wave === v.id), `wave ${v.id} never starts`).toBe(true);
      expect(Object.values(v.units).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    }
    for (const u of allUnits(m)) if (u.auraUntilZone) zone(u.auraUntilZone);
    expect(m.objectives.some((o) => !o.optional)).toBe(true);
    expect(m.fail.length).toBeGreaterThan(0);
  });

  it('never offers something the player cannot get', () => {
    const { buildings, units, upgrades = [], support = [] } = m.rules;
    const fitted = new Set(m.start.buildings.flatMap((b) => (b.faction ? [] : (b.upgrades ?? []))));
    const standing = new Set<BuildingType>([...buildings, ...m.start.buildings.filter((b) => !b.faction).map((b) => b.building)]);
    const canHave = (id: UpgradeId): boolean => {
      if (fitted.has(id)) return true;
      const def = UPGRADE_DEFS[id];
      return upgrades.includes(id) && standing.has(def.building) && def.requires.every((r) => standing.has(r)) && (!def.requiresUpgrade || canHave(def.requiresUpgrade));
    };
    for (const id of upgrades) expect(canHave(id), `upgrade ${id}`).toBe(true);
    for (const b of buildings) {
      const def = BUILDING_DEFS[b];
      expect(def.requires.every((r) => standing.has(r)), `${b} requirements`).toBe(true);
      if (def.requiresUpgrade) expect(canHave(def.requiresUpgrade), b).toBe(true);
    }
    for (const u of units) {
      const def = UNIT_DEFS[u];
      expect(def.trainedAt && standing.has(def.trainedAt), `${u} is trained nowhere`).toBe(true);
      expect(def.requires.every((r) => standing.has(r)), `${u} requirements`).toBe(true);
      if (def.requiresUpgrade) expect(canHave(def.requiresUpgrade), u).toBe(true);
    }
    for (const s of support) expect(canHave(SUPPORT_DEFS[s].requiresUpgrade), s).toBe(true);
  });

  it('puts units, buildings and resources on free ground', () => {
    const taken = check.terrain.blocked.slice();
    for (const b of m.start.buildings) {
      const size = BUILDING_DEFS[b.building].size;
      for (let j = b.ty; j < b.ty + size; j++) {
        for (let i = b.tx; i < b.tx + size; i++) {
          expect(taken[j * w + i], `${b.building} at ${b.tx},${b.ty} overlaps tile ${i},${j}`).toBe(0);
          taken[j * w + i] = 1;
        }
      }
    }
    for (const n of m.start.nodes) {
      const r = NODE_DEFS[n.node].radius;
      for (let j = Math.floor(n.y - r); j <= n.y + r; j++)
        for (let i = Math.floor(n.x - r); i <= n.x + r; i++)
          if (Math.hypot(i + 0.5 - n.x, j + 0.5 - n.y) < r) expect(taken[j * w + i], `${n.node} at ${n.x},${n.y} overlaps tile ${i},${j}`).toBe(0);
      expect(near(n, r + 2), `${n.node} at ${n.x},${n.y} cannot be reached`).toBeGreaterThanOrEqual(0);
    }
    for (const u of allUnits(m)) {
      const { air, radius } = UNIT_DEFS[u.unit];
      if (air) continue;
      const open = radius > 0.5 ? vehicles : walkers;
      expect(open[Math.floor(u.y) * w + Math.floor(u.x)], `${u.unit} at ${u.x},${u.y} stands in something (radius ${unitRadius(u)})`).toBe(1);
    }
  });

  it('keeps every goal, wave and route within walking distance', () => {
    for (const z of m.zones) expect(near(z, z.radius), `zone ${z.id}`).toBeGreaterThanOrEqual(0);
    for (const o of m.objectives) for (const p of o.markers ?? []) expect(near(p, 3), `marker of ${o.id}`).toBeGreaterThanOrEqual(0);
    for (const u of allUnits(m)) expect(near(u, 2), `${u.unit} at ${u.x},${u.y}`).toBeGreaterThanOrEqual(0);
    for (const b of allBuildings(m)) {
      const size = BUILDING_DEFS[b.building].size;
      expect(near({ x: b.tx + size / 2, y: b.ty + size / 2 }, size / 2 + 2.5), `${b.building} at ${b.tx},${b.ty}`).toBeGreaterThanOrEqual(0);
    }
    for (const v of m.ants.waves) for (const p of [v.from, ...(v.via ?? [])]) expect(near(p, 2), `wave ${v.id} at ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
    for (const v of m.ants.waves) {
      if (!v.tunnel) continue;
      expect(v.units.antTunneler).toBe(1);
      expect(Object.values(v.units).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(TUNNEL_GROUP);
      expect(near(v.tunnel.dig, 1), `digging spot of ${v.id}`).toBeGreaterThanOrEqual(0);
      for (const p of v.tunnel.exits) expect(near(p, 1), `exit of ${v.id} at ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
    }
    for (const p of [...(m.ants.scoutRoutes ?? []).flat(), ...allUnits(m).flatMap((u) => u.patrol ?? [])]) expect(near(p, 2), `route point ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
  });

  it('leaves room for vehicles where they have to go', () => {
    for (const u of allUnits(m)) {
      if (!u.convoy) continue;
      const wide = UNIT_DEFS[u.unit].radius > 0.5 ? vehicles : walkers;
      const dist = flood(wide, w, h, u);
      for (const p of u.convoy.path) expect(distanceNear(dist, w, h, p, 1.5), `convoy point ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
    }
    const hq = hqOf(m);
    if (!m.rules.units.some((u) => UNIT_DEFS[u].radius > 0.5 && !UNIT_DEFS[u].air) || !hq) return;
    const start = { x: hq.tx + 2, y: hq.ty + 2 };
    // Any tank-sized spot around the base must connect to every goal.
    let from: Vec2 | null = null;
    for (let r = 3; r < 9 && !from; r++)
      for (let a = 0; a < 16 && !from; a++) {
        const p = { x: start.x + Math.cos((a * Math.PI) / 8) * r, y: start.y + Math.sin((a * Math.PI) / 8) * r };
        if (vehicles[Math.floor(p.y) * w + Math.floor(p.x)]) from = p;
      }
    expect(from).not.toBeNull();
    const dist = flood(vehicles, w, h, from!);
    for (const z of m.zones) expect(distanceNear(dist, w, h, z, z.radius), `tank to zone ${z.id}`).toBeGreaterThanOrEqual(0);
    for (const b of allBuildings(m)) {
      const size = BUILDING_DEFS[b.building].size;
      if ((ANT_BUILDINGS as string[]).includes(b.building)) expect(distanceNear(dist, w, h, { x: b.tx + size / 2, y: b.ty + size / 2 }, size / 2 + 6), `tank to ${b.building}`).toBeGreaterThanOrEqual(0);
    }
  });

  it('has room in the base for every allowed building', () => {
    const hq = hqOf(m);
    if (!hq || !m.rules.buildings.length) return;
    const taken = check.solid.slice();
    // One of each, two for the small and cheap ones, with a walkway between them.
    for (const b of m.rules.buildings) {
      for (let copy = 0; copy < (BUILDING_DEFS[b].size <= 2 ? 2 : 1); copy++) {
        const size = BUILDING_DEFS[b].size;
        let placed = false;
        for (let r = 2; r <= 18 && !placed; r++) {
          for (let ty = hq.ty - r; ty <= hq.ty + 3 + r && !placed; ty++) {
            for (let tx = hq.tx - r; tx <= hq.tx + 3 + r && !placed; tx++) {
              if (!fits(check, b, tx, ty, taken)) continue;
              for (let j = ty - 1; j <= ty + size; j++) for (let i = tx - 1; i <= tx + size; i++) taken[j * w + i] = 1;
              placed = true;
            }
          }
        }
        expect(placed, `${b} copy ${copy + 1}`).toBe(true);
      }
    }
  });

  it('has enough resources, close enough to start with', () => {
    const plastic = m.start.nodes.filter((n) => NODE_DEFS[n.node].resource === 'plastic');
    const supply = m.start.plastic + plastic.reduce((n, p) => n + p.amount, 0);
    let needed = 0;
    for (const o of m.objectives) {
      if (o.kind === 'collect' && o.resource === 'plastic') needed = Math.max(needed, o.amount);
      if (o.kind === 'build') needed += BUILDING_DEFS[o.building].cost.plastic * o.count;
      if (o.kind === 'upgrade') needed += UPGRADE_DEFS[o.upgrade].cost.plastic * o.count;
      if (o.kind === 'train') needed += UNIT_DEFS[o.unit === 'combat' ? 'trooper' : o.unit].cost.plastic * o.count;
    }
    if (needed) expect(supply).toBeGreaterThanOrEqual(needed * 1.5);

    const hq = hqOf(m);
    if (!hq || !m.start.units.some((u) => u.unit === 'worker' && isPlayerUnit(u))) return;
    // The first gather order must work: a pile in sight, a short walk away.
    const session = createSession(m, { seed: 1 });
    session.tick();
    const centre = { x: hq.tx + 2, y: hq.ty + 2 };
    const close = [...session.state.nodes.values()].filter(
      (n) => n.resource === 'plastic' && Math.hypot(n.x - centre.x, n.y - centre.y) <= 14 && session.state.fog[Math.floor(n.y) * w + Math.floor(n.x)] !== FOG_HIDDEN,
    );
    expect(close.length, 'no explored plastic near the Command Post').toBeGreaterThan(0);
  });

  it('keeps ants off the starting position', () => {
    for (const u of allUnits(m)) {
      if (!isAntUnit(u.unit) || (u.faction ?? 'ants') !== 'ants' || u.asleep) continue;
      expect(near(u, 1), `${u.unit} at ${u.x},${u.y}`).toBeGreaterThan(14);
    }
    for (const v of m.ants.waves) if (v.at !== undefined) expect(v.at, `wave ${v.id}`).toBeGreaterThanOrEqual(90);
  });
});
