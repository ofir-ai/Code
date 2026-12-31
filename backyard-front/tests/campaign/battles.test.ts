import { describe, expect, it } from 'vitest';
import { FIELDS, battleMission, type BattleSetup } from '../../src/campaign/battles';
import { BUILDING_DEFS, NODE_DEFS } from '../../src/shared/catalog';
import { createSession } from '../../src/app/session';
import { distanceNear, fits, flood, inspectMap, standable } from './mapcheck';

const setup = (field: string, patch: Partial<BattleSetup> = {}): BattleSetup => ({ field, level: 'normal', stock: 'standard', ants: 'none', ...patch });

describe.each(FIELDS.map((f) => [f.name, f] as const))('battlefield %s', (_name, f) => {
  const m = battleMission(setup(f.id, { ants: 'many' }));
  const { width: w, height: h } = m.map;
  const check = inspectMap(m);
  const hqs = m.start.buildings.filter((b) => b.building === 'hq').map((b) => ({ x: b.tx + BUILDING_DEFS.hq.size / 2, y: b.ty + BUILDING_DEFS.hq.size / 2 }));

  it('is the same for both armies', () => {
    const { blocked } = check.terrain;
    let off = 0;
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) if (blocked[j * w + i] !== blocked[(h - 1 - j) * w + (w - 1 - i)]) off++;
    expect(off, 'tiles blocked on one side only').toBeLessThan(w * h * 0.004);
    expect(hqs[0].x + hqs[1].x).toBe(w);
    expect(hqs[0].y + hqs[1].y).toBe(h);
  });

  it('lets a tank drive from base to base, to every supply point, and haulers to every node', () => {
    const tank = flood(standable(check.solid, w, h, 1.0), w, h, { x: hqs[0].x + 3.5, y: hqs[0].y - 3 });
    expect(distanceNear(tank, w, h, hqs[1], 5)).toBeGreaterThan(20);
    for (const z of m.zones) expect(distanceNear(tank, w, h, z, z.radius), z.label).toBeGreaterThan(0);
    const foot = flood(standable(check.solid, w, h, 0.45), w, h, { x: hqs[0].x + 3.5, y: hqs[0].y - 3 });
    for (const n of m.start.nodes) expect(distanceNear(foot, w, h, n, NODE_DEFS[n.node].radius + 1.2), `${n.node} ${n.x},${n.y}`).toBeGreaterThan(0);
  });

  it('starts on open ground with room to build', () => {
    for (const b of m.start.buildings) expect(fits({ ...check, solid: check.terrain.blocked }, b.building, b.tx, b.ty), `${b.building} ${b.tx},${b.ty}`).toBe(true);
    for (const n of m.start.nodes) expect(check.terrain.blocked[Math.floor(n.y) * w + Math.floor(n.x)], `${n.node} ${n.x},${n.y}`).toBe(0);
    for (const hq of hqs) {
      let sites = 0;
      const size = BUILDING_DEFS.barracks.size;
      for (let ty = Math.floor(hq.y) - 13; ty <= hq.y + 13; ty += size) for (let tx = Math.floor(hq.x) - 13; tx <= hq.x + 13; tx += size) if (fits(check, 'barracks', tx, ty)) sites++;
      expect(sites).toBeGreaterThan(16);
    }
  });
});

describe('battles', () => {
  it('are won by taking every Command Post and lost with the last one', () => {
    const s = createSession(battleMission(setup('croquet')), { seed: 5 });
    const tan = [...s.state.buildings.values()].find((b) => b.faction === 'tan')!;
    expect(s.runtime.objectives[0].status).toBe('active');
    (s.sim as unknown as { world: { damage(t: unknown, n: number, by: unknown): void; killBuilding?(b: unknown): void } }).world.killBuilding!(tan);
    for (let i = 0; i < 4; i++) s.tick();
    expect(s.runtime.outcome).toBe('victory');
  });

  it('pay plastic for a supply point that is held', () => {
    const s = createSession(battleMission(setup('croquet', { level: 'easy' })), { seed: 5 });
    const men = [...s.state.units.values()].filter((u) => u.faction === 'player' && u.type === 'trooper').map((u) => u.id);
    const z = [...s.state.zones.values()].find((v) => v.id === 'west')!;
    s.issue({ type: 'move', units: men, x: z.x, y: z.y });
    let paid = 0;
    for (let i = 0; i < 20 * 60 && !paid; i++) for (const e of s.tick()) if (e.type === 'zoneSupply' && e.faction === 'player') paid = e.plastic;
    expect(paid).toBe(12);
  });
});
