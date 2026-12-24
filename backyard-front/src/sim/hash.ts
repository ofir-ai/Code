import type { Simulation } from '../shared/mission';

/** Order-sensitive fingerprint of everything that matters, for determinism tests. */
export function hashState(sim: Simulation): string {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  const buf = new DataView(new ArrayBuffer(8));
  const num = (n: number) => {
    buf.setFloat64(0, n);
    for (const v of [buf.getInt32(0), buf.getInt32(4)]) {
      h1 = Math.imul(h1 ^ v, 0x01000193);
      h2 = Math.imul(h2 ^ (h1 >>> 15) ^ v, 0x5bd1e995);
    }
  };
  const text = (s: string) => {
    for (let i = 0; i < s.length; i++) num(s.charCodeAt(i));
  };
  const s = sim.state;
  num(s.tick);
  num(s.waterLevel);
  for (const u of s.units.values()) {
    for (const v of [u.id, u.x, u.y, u.facing, u.aim, u.hp, u.target ?? 0, u.carrying?.amount ?? 0, u.orders.length, u.lastAttackTick]) num(v);
    text(u.faction + u.activity);
  }
  for (const b of s.buildings.values()) {
    for (const v of [b.id, b.hp, b.progress, b.queue.length, b.queue[0]?.progress ?? 0, b.target ?? 0, b.aim]) num(v);
    text(b.faction);
  }
  for (const n of s.nodes.values()) {
    num(n.id);
    num(n.amount);
  }
  for (const z of s.zones.values()) {
    text(z.owner);
    num(z.control);
  }
  for (const w of s.waves) num(w.eta);
  for (const v of [...Object.values(s.economy), ...Object.values(s.stats)]) num(v as number);
  let f = 0;
  for (let k = 0; k < s.fog.length; k++) f = (Math.imul(f, 31) + s.fog[k]) | 0;
  num(f);
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
