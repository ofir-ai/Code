import { describe, expect, it } from 'vitest';
import { createSession } from '../../src/app/session';
import { battleMission } from '../../src/campaign/battles';
import { Lockstep, type TurnMessage } from '../../src/net/lockstep';
import type { BattleSetup } from '../../src/shared/play';
import type { SideId } from '../../src/shared/types';
import { hashState } from '../../src/sim';
import { Commander } from '../../src/sim/commander';

const setup: BattleSetup = { field: 'croquet', level: 'normal', stock: 'rich', ants: 'few' };

/** One of two computers, with a commander in place of the person. */
function computer(seat: SideId, seed: number) {
  const session = createSession(battleMission(setup, 'person', seat), { seed });
  const inbox: { at: number; m: TurnMessage }[] = [];
  const outbox: TurnMessage[] = [];
  const log = { split: false, refused: 0 };
  const lock = new Lockstep(session, { seat, send: (m) => outbox.push(structuredClone(m)), onSplit: () => (log.split = true), onRefused: () => log.refused++ });
  const world = (session.sim as unknown as { world: ConstructorParameters<typeof Commander>[0] }).world;
  const mind = new Commander(world, world.player, { level: 'normal' }, 'normal', seed * 3 + (seat === 'tan' ? 1 : 0));
  (mind as unknown as { order: (c: unknown) => boolean }).order = (c) => lock.issue(c as Parameters<Lockstep['issue']>[0]).ok;
  return { seat, session, lock, inbox, outbox, log, mind };
}
type Computer = ReturnType<typeof computer>;

/** Real time in steps of 5 ms; each side draws at its own pace and messages take their time. */
function play(a: Computer, b: Computer, seconds: number, net: { delay(): number; frame: [number, number] }) {
  const due = [0, 0];
  const drawn = [0, 0];
  const owed = [0, 0];
  const waits = [0, 0];
  a.lock.start();
  b.lock.start();
  for (let now = 0; now < seconds * 1000; now += 5) {
    [a, b].forEach((me, i) => {
      const other = i ? a : b;
      for (const m of me.outbox.splice(0)) other.inbox.push({ at: Math.max(now + net.delay(), other.inbox.at(-1)?.at ?? 0), m });
      while (me.inbox.length && me.inbox[0].at <= now) me.lock.receive(me.inbox.shift()!.m);
      if (now < due[i]) return;
      due[i] = now + net.frame[i];
      owed[i] = Math.min(0.5, owed[i] + (now - drawn[i]) / 1000);
      drawn[i] = now;
      while (owed[i] >= 0.05) {
        if (!me.lock.ready()) {
          me.lock.wait();
          waits[i]++;
          break;
        }
        me.mind.update();
        me.lock.tick();
        owed[i] -= 0.05;
      }
    });
  }
  return waits;
}

/** Lets the one that is behind catch up, then compares the two worlds. */
function same(a: Computer, b: Computer): boolean {
  for (let guard = 0; a.session.state.tick !== b.session.state.tick && guard < 2000; guard++) {
    const [slow, fast] = a.session.state.tick < b.session.state.tick ? [a, b] : [b, a];
    for (const m of fast.outbox.splice(0)) slow.lock.receive(m);
    for (const { m } of slow.inbox.splice(0)) slow.lock.receive(m);
    if (!slow.lock.ready()) return false;
    slow.lock.tick();
  }
  return hashState(a.session.sim, 'player') === hashState(b.session.sim, 'tan');
}

describe('two computers in step', () => {
  it('stay the same on a home network', () => {
    const a = computer('player', 5), b = computer('tan', 5);
    play(a, b, 240, { delay: () => 3, frame: [16, 16] });
    expect(a.session.state.time).toBeGreaterThan(235);
    expect(a.log.split || b.log.split).toBe(false);
    expect(a.session.state.stats.unitsTrained).toBeGreaterThan(5);
    expect(a.session.state.rivals[0].stats).toEqual(b.session.state.stats);
    expect(same(a, b)).toBe(true);
    expect(a.lock.lead).toBeLessThan(5);
  });

  it('stay the same when one of them is slow and the line is bad', () => {
    let n = 1;
    const jitter = () => 40 + ((n = (n * 16807) % 2147483647) % 160);
    const a = computer('player', 9), b = computer('tan', 9);
    const waits = play(a, b, 180, { delay: jitter, frame: [16, 280] });
    expect(a.log.split || b.log.split).toBe(false);
    expect(same(a, b)).toBe(true);
    // The delay grows until neither waits much, so the battle runs at nearly full speed.
    expect(a.session.state.time).toBeGreaterThan(165);
    expect(waits[1]).toBeLessThan(80);
    expect(b.lock.lead).toBeGreaterThan(2);
  });

  it('notice when the worlds differ', () => {
    const a = computer('player', 5), b = computer('tan', 5);
    (b.session.state.economy as { plastic: number }).plastic += 1;
    play(a, b, 10, { delay: () => 3, frame: [16, 16] });
    expect(a.log.split && b.log.split).toBe(true);
  });

  it('do not move before both are ready, and go on alone once released', () => {
    const a = computer('player', 5);
    a.lock.start();
    expect(a.lock.ready()).toBe(false);
    a.lock.release();
    for (let i = 0; i < 40; i++) {
      expect(a.lock.ready()).toBe(true);
      a.lock.tick();
    }
    expect(a.session.state.tick).toBe(40);
  });

  it('answer an order at once when it cannot work', () => {
    const a = computer('player', 5);
    const hq = [...a.session.state.buildings.values()].find((b) => b.faction === 'player')!;
    expect(a.lock.issue({ type: 'train', building: hq.id, unit: 'worker' }).ok).toBe(true);
    const wall = a.lock.issue({ type: 'build', units: [], building: 'barracks', tx: 0, ty: 0 });
    expect(wall.ok).toBe(false);
  });
});
