import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../../src/campaign/missions';
import { createSession } from '../../src/app/session';
import { ANT_BUILDINGS, BUILDING_DEFS, NODE_DEFS, SPEAKERS, UNIT_DEFS, isAntUnit } from '../../src/shared/catalog';
import type { MissionDef, ObjectiveDef, TriggerAction, TriggerCondition, UnitSpawn } from '../../src/shared/mission';
import { MISSION_COUNT } from '../../src/shared/save';
import { FOG_HIDDEN, type Vec2 } from '../../src/shared/types';
import { distanceNear, fits, flood, inspectMap, standable, unitRadius } from './mapcheck';

const TITLES = [
  'Sandbox Outpost', 'Beneath the Flowerpot', 'Stepping Stones', 'The Garden Hose', 'Block Fort', 'Under the Bench', 'Tall Grass', 'Sprinkler Surge',
  'Compost Corner', 'The Rescue Run', 'Planter Pass', 'Backyard After Dark', 'The Anthill', 'The Long Siege', 'The Nest Gate',
];

const actions = (m: MissionDef): TriggerAction[] => m.triggers.flatMap((t) => t.do);
const allUnits = (m: MissionDef): UnitSpawn[] => [...m.start.units, ...actions(m).flatMap((a) => (a.kind === 'spawnUnits' ? a.units : []))];
const allBuildings = (m: MissionDef) => [...m.start.buildings, ...actions(m).flatMap((a) => (a.kind === 'spawnBuildings' ? a.buildings : []))];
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
    expect(MISSIONS.map((m) => m.id)).toEqual(Array.from({ length: MISSION_COUNT }, (_, i) => i + 1));
    expect(MISSIONS.map((m) => m.title)).toEqual(TITLES);
  });

  it('uses fifteen different layouts', () => {
    const shape = (m: MissionDef) => JSON.stringify([m.map.patches, m.map.props.filter((p) => p.kind !== 'clover'), m.map.hoses]);
    expect(new Set(MISSIONS.map(shape)).size).toBe(MISSIONS.length);
  });
});

describe.each(MISSIONS.map((m) => [`${m.id} ${m.title}`, m] as const))('mission %s', (_name, m) => {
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
    const ids = [...Object.keys(UNIT_DEFS), ...Object.keys(BUILDING_DEFS)].filter((k) => /[A-Z]|^hq$|gunnest|lightpost/.test(k));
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

    const visit = (o: ObjectiveDef) => {
      o.after?.forEach(objective);
      if ('zone' in o && o.zone) o.kind === 'collect' && tags.has(o.zone) ? tag(o.zone) : zone(o.zone);
      if ('zones' in o) o.zones.forEach(zone);
      if (o.kind === 'defeatWaves') o.waves.forEach(wave);
      if (o.kind === 'destroy' || o.kind === 'escort' || o.kind === 'rescue') tag(o.tag, o.count);
      if (o.kind === 'reach' && o.tag) tag(o.tag, o.count);
      if (o.kind === 'build') expect(m.rules.buildings).toContain(o.building);
      if (o.kind === 'train' && o.unit !== 'combat') expect(m.rules.units).toContain(o.unit);
      if (o.kind === 'script') expect(actions(m).some((a) => a.kind === 'completeObjective' && a.id === o.id)).toBe(true);
    };
    m.objectives.forEach(visit);
    for (const f of m.fail) {
      if (f.kind === 'tagLost') tag(f.tag, f.minAlive);
      if (f.kind === 'buildingLost') tag(f.tag);
      if (f.kind === 'zoneLost') f.zones.forEach(zone);
    }
    const conds = [...m.triggers.map((t) => t.when), ...(m.tips ?? []).flatMap((t) => [t.when, t.until])].flatMap((c) =>
      c && c.kind !== 'uiEvent' && c.kind !== 'seconds' ? conditions(c) : [],
    );
    for (const c of conds) {
      if ('zone' in c) zone(c.zone);
      if (c.kind === 'objective') objective(c.id);
      if (c.kind === 'waveDefeated') wave(c.wave);
      if (c.kind === 'destroyed' || c.kind === 'rescued') tag(c.tag);
      if (c.kind === 'zoneEntered' && c.tag) tag(c.tag);
    }
    for (const a of actions(m)) {
      if (a.kind === 'startWave') wave(a.wave);
      if (a.kind === 'completeObjective') objective(a.id);
      if (a.kind === 'convertTag') tag(a.tag);
      if (a.kind === 'zoneVisible') zone(a.zone);
      if (a.kind === 'message') expect(Object.keys(SPEAKERS)).toContain(a.speaker);
    }
    for (const v of m.ants.waves) {
      if (v.requiresTag) tag(v.requiresTag);
      if (typeof v.target === 'object' && 'tag' in v.target) tag(v.target.tag);
      // Something has to start every wave: the clock or the script.
      expect(v.at !== undefined || actions(m).some((a) => a.kind === 'startWave' && a.wave === v.id), `wave ${v.id} never starts`).toBe(true);
      expect(Object.values(v.units).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    }
    expect(m.objectives.some((o) => !o.optional)).toBe(true);
    expect(m.fail.length).toBeGreaterThan(0);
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
      const open = u.unit === 'tank' || u.unit === 'truck' ? vehicles : walkers;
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
    for (const p of [...(m.ants.scoutRoutes ?? []).flat(), ...allUnits(m).flatMap((u) => u.patrol ?? [])]) expect(near(p, 2), `route point ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
  });

  it('leaves room for vehicles where they have to go', () => {
    for (const u of allUnits(m)) {
      if (!u.convoy) continue;
      const wide = u.unit === 'truck' || u.unit === 'tank' ? vehicles : walkers;
      const dist = flood(wide, w, h, u);
      for (const p of u.convoy.path) expect(distanceNear(dist, w, h, p, 1.5), `convoy point ${p.x},${p.y}`).toBeGreaterThanOrEqual(0);
    }
    const hq = hqOf(m);
    if (!m.rules.units.includes('tank') || !hq) return;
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
      if (!isAntUnit(u.unit)) continue;
      expect(near(u, 1), `${u.unit} at ${u.x},${u.y}`).toBeGreaterThan(14);
    }
    for (const v of m.ants.waves) if (v.at !== undefined) expect(v.at, `wave ${v.id}`).toBeGreaterThanOrEqual(90);
  });
});
