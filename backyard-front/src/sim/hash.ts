import type { Simulation } from '../shared/mission';
import type { SideId, SideView } from '../shared/types';

/**
 * Order-sensitive fingerprint of everything that matters, for determinism
 * tests, saved games and network play.
 *
 * In a battle between two people both computers call their own army 'player'.
 * `seat` says which army of the map is meant by that, so that both of them
 * arrive at the same fingerprint for the same battle.
 */
export function hashState(sim: Simulation, seat: SideId = 'player'): string {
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
  const swapped = seat === 'tan';
  const who = (f: string) => (!swapped ? f : f === 'player' ? 'tan' : f === 'tan' ? 'player' : f);
  const s = sim.state;
  num(s.tick);
  num(s.waterLevel);
  for (const u of s.units.values()) {
    for (const v of [u.id, u.x, u.y, u.facing, u.aim, u.hp, u.target ?? 0, u.carrying?.amount ?? 0, u.orders.length, u.lastAttackTick, u.windup, u.charges?.left ?? -1, u.empowered ? 1 : 0, u.slowed ? 1 : 0, u.asleep ? 1 : 0, u.fallen]) num(v);
    text(who(u.faction) + u.activity);
  }
  for (const b of s.buildings.values()) {
    for (const v of [b.id, b.hp, b.progress, b.queue.length, b.queue[0]?.progress ?? 0, b.target ?? 0, b.aim, b.upgrading?.progress ?? -1, b.shut ? 1 : 0]) num(v);
    text(who(b.faction) + b.upgrades.join());
  }
  for (const n of s.nodes.values()) {
    num(n.id);
    num(n.amount);
  }
  for (const z of s.zones.values()) {
    text(who(z.owner));
    num(swapped ? 0 - z.control : z.control);
  }
  for (const w of s.waves) num(w.eta);
  for (const p of s.pads.values()) for (const v of [p.id, p.left, p.expires]) num(v);
  for (const m of s.mines.values()) {
    for (const v of [m.id, m.x, m.y, m.armed ? 1 : 0, m.known ? 1 : 0]) num(v);
    text(who(m.faction));
  }
  for (const d of s.digs) for (const v of [d.id, d.x, d.y, d.progress]) num(v);
  for (const h of s.hazards) for (const v of [h.x, h.y, h.facing, h.eta, h.progress]) num(v);
  text(s.ambient.lighting);
  num(s.ambient.vision);
  num(s.mownVersion);
  const side = (v: SideView) => {
    for (const n of Object.values(v.support)) num(n);
    for (const n of [...Object.values(v.economy), ...Object.values(v.stats)]) num(n as number);
    let f = 0;
    for (let k = 0; k < v.fog.length; k++) f = (Math.imul(f, 31) + v.fog[k]) | 0;
    num(f);
  };
  const sides: SideView[] = s.rival ? [s, s.rival] : [s];
  for (const v of swapped ? sides.reverse() : sides) side(v);
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
