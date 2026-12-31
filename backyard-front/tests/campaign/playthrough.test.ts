import { afterAll, describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { MISSIONS } from '../../src/campaign/missions';
import { CAMPAIGNS } from '../../src/shared/campaign';
import { BUILDING_DEFS } from '../../src/shared/catalog';
import type { FailDef, GameSession, MissionDef } from '../../src/shared/mission';
import type { Vec2 } from '../../src/shared/types';
import { RELAXED } from './bots';
import { playMission, type RunResult } from './run';

/**
 * Plays the real campaign on the real simulation. The bot has only the player's
 * commands and the player's view, so a win here is a win a person can get.
 */
const SEEDS = [1, 2];
const TIME_LIMIT = 14 * 60;
/** Faster than this would mean the mission has no content for a person either. */
const TOO_EASY = 120;

const report: string[] = [];
const row = (id: number, label: string, r: RunResult) =>
  report.push(`${String(id).padStart(2)}  ${label.padEnd(8)} ${r.outcome.padEnd(8)} ${String(r.time).padStart(5)} s  lost ${String(r.lost).padStart(3)}  beaten ${String(r.killed).padStart(4)}  trained ${String(r.trained).padStart(3)}  base ${Math.round(r.lowestHq * 100)}%`);

afterAll(() => {
  console.log(['', 'Mission runs', ...report].join('\n'));
});

describe.each(MISSIONS.map((m) => [`${m.id} ${m.title}`, m] as const))('mission %s', (_name, m) => {
  it.each(SEEDS)('can be won on normal, seed %i', (seed) => {
    const r = playMission(m.id, { seed, limit: TIME_LIMIT });
    row(m.id, `seed ${seed}`, r);
    expect(r.outcome, `${r.reason} ${r.objectives}`).toBe('victory');
    expect(r.time).toBeGreaterThan(TOO_EASY);
  }, 60_000);

  it('can also be won by a relaxed player', () => {
    const r = playMission(m.id, { seed: 3, style: RELAXED, limit: 18 * 60 });
    row(m.id, 'relaxed', r);
    expect(r.outcome, `${r.reason} ${r.objectives}`).toBe('victory');
  }, 60_000);

  it.skipIf(!m.objectives.some((o) => o.optional))('its optional objectives can be completed as well', () => {
    const r = playMission(m.id, { seed: 1, style: { thorough: true }, limit: TIME_LIMIT });
    row(m.id, 'thorough', r);
    expect(r.outcome, `${r.reason} ${r.objectives}`).toBe('victory');
    for (const o of m.objectives) expect(r.objectives).toContain(`${o.id}:done`);
  }, 60_000);

  // The first mission of a campaign waits for its student; every other one punishes an absent player.
  it.skipIf(CAMPAIGNS.some((c) => c.first === m.id))('is lost by doing nothing', () => {
    const r = playMission(m.id, { bot: false, limit: 20 * 60 });
    row(m.id, 'idle', r);
    expect(r.outcome).toBe('defeat');
    expect(m.fail.map((f) => f.reason)).toContain(r.reason);
  }, 60_000);

  it.each(m.fail.map((f, i) => [f.kind, i] as const))('can be lost through %s (rule %i)', (_kind, i) => {
    const r = provoke(m, m.fail[i]);
    expect([r.outcome, r.reason]).toEqual(['defeat', m.fail[i].reason]);
  }, 60_000);
});

it('mission 1 is lost when the raid meets no resistance', () => {
  const m = MISSIONS[0];
  const session = createSession(m, { seed: 1 });
  // The orders are followed, but the soldiers are parked in a far corner.
  const squad = [...session.state.units.values()].filter((u) => u.type === 'trooper').map((u) => u.id);
  session.issue({ type: 'move', units: squad, x: 41, y: 47 });
  session.sim.script.startWave('raid');
  while (session.runtime.outcome === 'playing' && session.state.time < 600) session.tick();
  expect(session.runtime.outcome).toBe('defeat');
}, 60_000);

it('mission 31 is lost when the Tan squad meets no resistance', () => {
  const m = MISSIONS.find((x) => x.id === 31)!;
  const session = createSession(m, { seed: 1 });
  const squad = [...session.state.units.values()].filter((u) => u.tag === 'squad').map((u) => u.id);
  session.issue({ type: 'move', units: squad, x: 5, y: 5 });
  const raid = m.triggers.find((t) => t.id === 'raid-comes')!.do.flatMap((a) => (a.kind === 'spawnUnits' ? a.units : []));
  session.sim.script.spawnUnits(raid);
  while (session.runtime.outcome === 'playing' && session.state.time < 900) session.tick();
  expect(session.runtime.outcome).toBe('defeat');
}, 60_000);

/** Drops an overwhelming number of ants where it hurts, with only this rule active. */
function provoke(m: MissionDef, rule: FailDef): GameSession['runtime'] {
  // A clock that starts with an objective: that objective is done after two seconds.
  const after = rule.kind === 'timeout' ? rule.after : undefined;
  const early: Partial<MissionDef> = after
    ? { objectives: m.objectives.map((o) => (o.id === after ? { id: o.id, text: o.text, kind: 'script' } : o)), triggers: [{ id: 'early', when: { kind: 'time', at: 2 }, do: [{ kind: 'completeObjective', id: after }] }] }
    : {};
  const session = createSession({ ...m, ...early, fail: [rule] }, { seed: 1 });
  const { state, sim, runtime } = session;
  const targets = (): Vec2[] => {
    const own = [...state.buildings.values()].filter((b) => b.faction !== 'ants');
    switch (rule.kind) {
      case 'noHq':
        return own.filter((b) => b.type === 'hq').map((b) => ({ x: b.x, y: b.y + BUILDING_DEFS.hq.size / 2 + 1.5 }));
      case 'buildingLost':
        return own.filter((b) => b.tag === rule.tag).map((b) => ({ x: b.x, y: b.y + b.size / 2 + 1.5 }));
      case 'tagLost':
        sim.script.convertTag(rule.tag, 'player');
        return [...state.units.values()].filter((u) => u.tag === rule.tag).slice(0, 4).map((u) => ({ x: u.x, y: u.y }));
      case 'zoneLost':
        return m.zones.filter((z) => rule.zones.includes(z.id)).map((z) => ({ x: z.x, y: z.y }));
      case 'noUnits':
        return [...state.units.values()].filter((u) => u.faction === 'player').slice(0, 4).map((u) => ({ x: u.x, y: u.y }));
      case 'timeout':
      case 'escaped': // nobody has to do anything for this
        return [];
    }
  };
  // Reinforcements appear late in some missions, so make them appear now.
  for (const t of m.triggers) for (const a of t.do) if (a.kind === 'spawnUnits' && rule.kind === 'tagLost' && a.units.some((u) => u.tag === rule.tag)) sim.script.spawnUnits(a.units);
  for (let i = 0; i < 20 * 60 * 20 && runtime.outcome === 'playing'; i++) {
    if (i % 200 === 20 && state.units.size < 220) sim.script.spawnUnits(targets().map((p) => ({ unit: 'antMajor', x: p.x, y: p.y, count: 6, guard: { radius: 8 } })));
    session.tick();
  }
  return runtime;
}
