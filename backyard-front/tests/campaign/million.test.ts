import { afterAll, describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { MILLION, millionBattle as m } from '../../src/campaign/battles/million';
import { millionTips } from '../../src/screens/content';
import { BUILDING_DEFS, NODE_DEFS, PLAYER_BUILD_MENU, SPEAKERS, SUPPORTS, UNIT_DEFS, UPGRADES } from '../../src/shared/catalog';
import type { GameEvent } from '../../src/shared/events';
import type { Difficulty, GameSession } from '../../src/shared/mission';
import { RIVALS, type RivalId, type SideId } from '../../src/shared/types';
import { createBot } from './bots';
import type { PlayStyle } from './bots/autoplayer';
import { distanceNear, fits, flood, inspectMap, standable } from './mapcheck';

/** The one stage against three armies at once. The general map checks are in missions.test.ts. */

const report: string[] = [];
afterAll(() => console.log(['', 'Million Battle', ...report].join('\n')));

const minutes = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function play(level: Difficulty, seed: number, o: { bot?: boolean; style?: PlayStyle; limit: number; each?: (s: GameSession) => boolean | void }) {
  const session = createSession(m, { seed, difficulty: level });
  const bot = o.bot === false ? null : createBot(session, o.style);
  const events: GameEvent[] = [];
  let peak = 0;
  for (let i = 0; i < o.limit * 20 && session.runtime.outcome === 'playing'; i++) {
    bot?.update();
    for (const e of session.tick()) if (e.type === 'armyOut') events.push(e);
    peak = Math.max(peak, session.state.units.size);
    if (o.each?.(session)) break;
  }
  const { state, runtime } = session;
  report.push(`${level.padEnd(6)} seed ${seed}  ${runtime.outcome.padEnd(8)} ${minutes(state.time).padStart(5)}  lost ${String(state.stats.unitsLost).padStart(3)}  most on the map ${peak}  ${state.rivals.map((r) => (r.out ? `${r.id} out ${minutes(r.out.time)} by ${r.out.by}` : `${r.id} in`)).join(', ')}`);
  return { session, state, runtime, events };
}

const collapse = (s: GameSession, army: SideId) => {
  const { world } = s.sim as unknown as { world: { killBuilding(b: unknown): void } };
  for (const b of [...s.state.buildings.values()]) if (b.type === 'hq' && b.faction === army) world.killBuilding(b);
};
const run = (s: GameSession, seconds: number) => Array.from({ length: seconds * 20 }, () => s.tick()).flat();

describe('Million Battle, the yard', () => {
  const { width: w, height: h } = m.map;
  const check = inspectMap(m);
  const base = (army?: RivalId) => m.start.buildings.filter((b) => b.faction === army);
  const post = (army?: RivalId) => {
    const b = base(army).find((x) => x.building === 'hq')!;
    return { x: b.tx + BUILDING_DEFS.hq.size / 2, y: b.ty + BUILDING_DEFS.hq.size / 2 };
  };

  it('hands over one million plastic, one million power and the whole catalog', () => {
    const s = createSession(m, { seed: 1 });
    expect([MILLION, s.state.economy.plastic, s.state.economy.power]).toEqual([1_000_000, 1_000_000, 1_000_000]);
    expect(m.rules.buildings).toEqual(PLAYER_BUILD_MENU);
    expect(m.rules.upgrades).toEqual(UPGRADES);
    expect(m.rules.support).toEqual(SUPPORTS);
    expect(new Set(m.rules.units)).toEqual(new Set(Object.entries(UNIT_DEFS).filter(([, d]) => d.trainedAt).map(([id]) => id)));
  });

  it('has a finished base for each of the three, laid out alike in three corners', () => {
    const shape = (army: RivalId) => {
      const mid = post(army);
      return base(army).filter((b) => ['hq', 'barracks', 'workshop', 'power'].includes(b.building)).map((b) => `${b.building} ${Math.abs(b.tx + BUILDING_DEFS[b.building].size / 2 - mid.x)},${Math.abs(b.ty + BUILDING_DEFS[b.building].size / 2 - mid.y)}`);
    };
    expect(shape('blue')).toEqual(shape('tan'));
    expect(shape('red')).toEqual(shape('tan'));
    const corner = (army?: RivalId) => [post(army).x > w / 2, post(army).y > h / 2];
    expect([corner(), ...RIVALS.map(corner)]).toEqual([[false, true], [false, false], [true, true], [true, false]]);
    // Each of them is a different army all the same.
    const men = (army: RivalId) => JSON.stringify(m.start.units.filter((u) => u.faction === army).map((u) => [u.unit, u.count]));
    expect(new Set(RIVALS.map(men)).size).toBe(3);
    expect(new Set(RIVALS.map((r) => JSON.stringify(m[r]!.commander!.mix))).size).toBe(3);
  });

  it('lets a tank drive from every base to every other one and to the gnome, all about as far', () => {
    const open = standable(check.solid, w, h, 1.0);
    const { blocked } = check.terrain;
    for (const b of m.start.buildings) expect(fits({ ...check, solid: blocked }, b.building, b.tx, b.ty), `${b.building} ${b.tx},${b.ty}`).toBe(true);
    const near: number[] = [];
    for (const army of [undefined, ...RIVALS]) {
      const p = post(army);
      const gate = [4, 5, 6].flatMap((r) => Array.from({ length: 24 }, (_, a) => ({ x: p.x + Math.cos((a * Math.PI) / 12) * r, y: p.y + Math.sin((a * Math.PI) / 12) * r }))).find((q) => open[Math.floor(q.y) * w + Math.floor(q.x)])!;
      const reach = flood(open, w, h, gate);
      for (const other of [undefined, ...RIVALS]) if (other !== army) expect(distanceNear(reach, w, h, post(other), 6), `${army ?? 'player'} to ${other ?? 'player'}`).toBeGreaterThan(50);
      near.push(distanceNear(reach, w, h, m.zones[0], m.zones[0].radius));
      const foot = flood(standable(check.solid, w, h, 0.45), w, h, gate);
      for (const n of m.start.nodes) expect(distanceNear(foot, w, h, n, NODE_DEFS[n.node].radius + 1.2), `${n.node} ${n.x},${n.y}`).toBeGreaterThan(0);
    }
    expect(Math.min(...near)).toBeGreaterThan(30);
    expect(Math.max(...near) - Math.min(...near)).toBeLessThan(25);
  });

  it('leaves room on our side for a base worth a million', () => {
    const { x, y } = post();
    const size = BUILDING_DEFS.workshop.size;
    let sites = 0;
    for (let ty = Math.floor(y) - 16; ty <= y + 14; ty += size + 1) for (let tx = 2; tx <= x + 17; tx += size + 1) if (fits(check, 'workshop', tx, ty)) sites++;
    expect(sites).toBeGreaterThan(14);
  });
});

describe('Million Battle, the course of things', () => {
  it.each([['easy', 1], ['normal', 1], ['normal', 2], ['hard', 1]] as const)('can be won on %s, seed %i', (level, seed) => {
    const { runtime, state, events } = play(level, seed, { limit: 20 * 60 });
    expect(runtime.outcome, runtime.reason).toBe('victory');
    expect(state.time).toBeGreaterThan(300);
    expect(state.rivals.every((r) => r.out)).toBe(true);
    expect(events).toHaveLength(3);
    // Money was never the question.
    expect(state.economy.plastic).toBeGreaterThan(MILLION / 2);
  }, 60_000);

  it('can also be won by a relaxed player', () => {
    expect(play('normal', 3, { style: { pace: 4, start: 30, haulers: 6 }, limit: 25 * 60 }).runtime.outcome).toBe('victory');
  }, 60_000);

  it('is lost by doing nothing, even with a million in the box', () => {
    const { runtime, state } = play('normal', 1, { bot: false, limit: 30 * 60 });
    expect([runtime.outcome, runtime.reason]).toEqual(['defeat', m.fail[0].reason]);
    expect(state.time).toBeGreaterThan(180);
    expect(state.economy.plastic).toBe(MILLION);
  }, 60_000);

  it('has the three at each other as well, long before we get to them', () => {
    const { state } = play('normal', 4, { bot: false, limit: 5 * 60 });
    for (const r of state.rivals) expect(r.stats.unitsLost, r.id).toBeGreaterThan(8);
  }, 60_000);
});

describe('Million Battle, its orders', () => {
  it('ask for each army by itself, in any order, whoever does it', () => {
    const s = createSession(m, { seed: 8 });
    const status = () => s.runtime.objectives.map((o) => `${o.id} ${o.status}`);
    run(s, 2);
    collapse(s, 'red');
    const said = run(s, 10);
    expect(status()).toEqual(['tan active', 'blue active', 'red complete']);
    expect(said.flatMap((e) => (e.type === 'message' ? [e.speaker] : []))).toContain(SPEAKERS.red);
    collapse(s, 'tan');
    const last = run(s, 12);
    expect(status()).toEqual(['tan complete', 'blue active', 'red complete']);
    expect(last.some((e) => e.type === 'message' && e.text.startsWith('Two down'))).toBe(true);
    expect(s.runtime.outcome).toBe('playing');
    collapse(s, 'blue');
    run(s, 1);
    expect(s.runtime.outcome).toBe('victory');
  });

  it('end with our last Command Post, whatever is in the box', () => {
    const s = createSession(m, { seed: 8 });
    run(s, 1);
    collapse(s, 'player');
    run(s, 1);
    expect([s.runtime.outcome, s.runtime.reason]).toEqual(['defeat', m.fail[0].reason]);
  });

  it('give a word of advice after a defeat that fits what happened', () => {
    const cap = m.rules.unitCap;
    const tips = [{ time: 200, unitsTrained: 4, unitsLost: 9 }, { time: 900, unitsTrained: 30, unitsLost: 30 }, { time: 1500, unitsTrained: 220, unitsLost: 200 }].map((r) => millionTips(r, cap));
    expect(new Set(tips).size).toBe(3);
    expect(tips[1]).toContain(String(cap));
  });
});
