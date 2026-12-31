import { describe, expect, it } from 'vitest';
import { hashState } from '../../src/sim';
import { overlaps, rig, wall, type FixtureOptions } from './fixtures';

const battle: FixtureOptions = {
  width: 96, height: 96,
  map: { props: [...wall(48, 96, 40, 4), { kind: 'flowerpot', x: 30, y: 30 }, { kind: 'rock', x: 64, y: 60 }], patches: [{ surface: 'tallgrass', shape: 'circle', x: 60, y: 40, r: 6 }] },
  buildings: [{ building: 'hq', tx: 8, ty: 40 }, { building: 'barracks', tx: 16, ty: 40 }, { building: 'gunnest', tx: 40, ty: 40 }, { building: 'nest', tx: 80, ty: 40 }],
  units: [{ unit: 'worker', x: 14, y: 46, count: 6 }, { unit: 'trooper', x: 24, y: 44, count: 8 }],
  nodes: [{ node: 'toyCastle', x: 20, y: 54, amount: 3000 }, { node: 'crumbs', x: 70, y: 50, amount: 200 }],
  ants: {
    garrison: { antSoldier: 4, antSpitter: 2 }, foragersPerNest: 2, scoutInterval: 20, scoutRoutes: [[{ x: 60, y: 42 }, { x: 30, y: 42 }]],
    raids: { firstAt: 40, interval: 40, size: 5, growth: 2, maxSize: 14, mix: ['antSoldier', 'antSpitter'] },
    waves: [{ id: 'a', label: 'A', at: 30, from: { x: 78, y: 44 }, units: { antSoldier: 8, antMajor: 1 }, target: 'hq' }],
  },
};

function play(seed: number, probes: number[]): string[] {
  const g = rig({ ...battle, seed });
  const out: string[] = [];
  const workers = g.units('worker').map((u) => u.id), men = g.units('trooper').map((u) => u.id);
  const node = [...g.sim.state.nodes.values()][0].id;
  const barracks = [...g.sim.state.buildings.values()][1].id;
  let t = 0;
  g.run(120, () => {
    t++;
    if (t === 5) g.sim.issue({ type: 'gather', units: workers, node });
    if (t === 20) g.sim.issue({ type: 'build', units: workers.slice(0, 2), building: 'depot', tx: 24, ty: 52 });
    if (t % 200 === 0) g.sim.issue({ type: 'train', building: barracks, unit: 'trooper' });
    if (t === 400) g.sim.issue({ type: 'attackMove', units: men, x: 60, y: 42 });
    if (probes.includes(t)) out.push(hashState(g.sim));
  });
  return out;
}

describe('engine', () => {
  it('is deterministic for the same seed and commands', () => {
    const probes = [100, 700, 1500, 2399];
    const a = play(7, probes), b = play(7, probes);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(probes.length);
    expect(play(8, probes)[3]).not.toBe(a[3]);
  });

  it('keeps every body out of walls through a long, messy battle', () => {
    const g = rig(battle);
    g.sim.issue({ type: 'gather', units: g.units('worker').map((u) => u.id), node: [...g.sim.state.nodes.values()][0].id });
    g.run(150, () => expect(overlaps(g.sim)).toEqual([]));
  });

  it('steps 150 units on a 128x128 map well inside the budget', () => {
    // The sim is deterministic, so tick N does identical work in every run.
    // Taking the fastest of three runs per tick removes pauses caused by other
    // programs on the machine without hiding expensive ticks.
    const runs = [0, 1, 2].map(perfRun);
    const times = runs[0].times.map((t, i) => Math.min(t, runs[1].times[i], runs[2].times[i]));
    const { max } = runs[0];
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const p99 = [...times].sort((a, b) => a - b)[Math.floor(times.length * 0.99)];
    console.log(`perf: up to ${max} units, mean ${mean.toFixed(3)} ms, p99 ${p99.toFixed(2)} ms, max ${Math.max(...times).toFixed(2)} ms`);
    expect(max).toBeGreaterThanOrEqual(145);
    expect(mean).toBeLessThan(1.5);
    expect(p99).toBeLessThan(6);
  }, 20000);

  function perfRun(): { times: number[]; max: number } {
    const props = [];
    for (let i = 0; i < 60; i++) props.push({ kind: 'rock' as const, x: 10 + ((i * 37) % 108), y: 10 + ((i * 53) % 108) });
    const g = rig({
      width: 128, height: 128, map: { props }, unitCap: 200,
      buildings: [{ building: 'hq', tx: 20, ty: 60 }, { building: 'nest', tx: 100, ty: 60 }],
      nodes: [{ node: 'toyCastle', x: 32, y: 70, amount: 9000 }],
      units: [{ unit: 'trooper', x: 40, y: 64, count: 50 }, { unit: 'worker', x: 28, y: 70, count: 20 }, { unit: 'tank', x: 36, y: 56, count: 6 }, { unit: 'lobber', x: 36, y: 74, count: 9 }],
      ants: { waves: [{ id: 'w', label: 'W', at: 2, warning: 0, from: { x: 98, y: 64 }, units: { antSoldier: 45, antSpitter: 15, antMajor: 5 }, target: 'hq' }] },
    });
    g.sim.issue({ type: 'gather', units: g.units('worker').map((u) => u.id), node: [...g.sim.state.nodes.values()][0].id });
    const army = g.units(undefined, 'player').filter((u) => u.type !== 'worker').map((u) => u.id);
    const times: number[] = [];
    let max = 0;
    for (let t = 0; t < 1600; t++) {
      if (t % 200 === 60) g.sim.issue({ type: 'attackMove', units: army.filter((id) => g.sim.state.units.has(id)), x: 50 + ((t * 7) % 50), y: 30 + ((t * 11) % 70) });
      const s = performance.now();
      g.sim.step();
      times.push(performance.now() - s);
      g.sim.drainEvents();
      max = Math.max(max, g.sim.state.units.size);
    }
    times.splice(0, 40);
    return { times, max };
  }
});
