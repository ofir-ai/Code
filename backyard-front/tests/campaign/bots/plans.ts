import type { Vec2 } from '../../../src/shared/types';
import { centre, dist, type AutoPlayer } from './autoplayer';

/** A plan sets the bot up once and returns what it does each time it looks. */
export type Plan = (p: AutoPlayer) => () => void;

const at = (x: number, y: number): Vec2 => ({ x, y });

/** The dirt road of The Garden Hose, as drawn on the ground. */
const GARDEN_ROAD = [at(17, 65), at(34, 66), at(54, 64), at(74, 65), at(84, 58), at(85, 46), at(76, 39), at(56, 38), at(36, 40), at(20, 37), at(13, 27), at(17, 15), at(34, 12), at(54, 13), at(74, 12), at(86, 13)];

/** Point `lead` tiles further along a road, seen from the position `from`. */
function ahead(road: readonly Vec2[], from: Vec2, lead: number): Vec2 {
  let bestD = Infinity;
  let bestS = 0;
  let walked = 0;
  for (let i = 0; i < road.length - 1; i++) {
    const len = dist(road[i], road[i + 1]);
    for (let s = 0; s <= len; s += 0.5) {
      const p = { x: road[i].x + ((road[i + 1].x - road[i].x) * s) / len, y: road[i].y + ((road[i + 1].y - road[i].y) * s) / len };
      const d = dist(p, from);
      if (d < bestD) (bestD = d), (bestS = walked + s);
    }
    walked += len;
  }
  let rest = bestS + lead;
  for (let i = 0; i < road.length - 1; i++) {
    const len = dist(road[i], road[i + 1]);
    if (rest <= len) return { x: road[i].x + ((road[i + 1].x - road[i].x) * rest) / len, y: road[i].y + ((road[i + 1].y - road[i].y) * rest) / len };
    rest -= len;
  }
  return road[road.length - 1];
}

export const PLANS: Record<number, Plan> = {
  // Sandbox Outpost: follow the orders, then meet the raid in the gap.
  1: (p) => {
    p.workerGoal = 5;
    return () => {
      if (p.done('gather')) p.wishes = [{ type: 'depot', near: at(21.5, 41.5), radius: 6 }];
      p.runBase();
      p.guard('main', p.done('lookout') ? at(38, 31) : at(33, 24), at(30, 31), 18);
    };
  },

  // Beneath the Flowerpot: stand at the gap that is announced.
  2: (p) => {
    p.workerGoal = 6;
    p.wishes = [{ type: 'barracks' }];
    return () => {
      p.runBase();
      const north = p.warned((l) => l.includes('north'));
      p.guard('main', north ? at(30, 31) : at(36, 38), at(25, 40), 20);
    };
  },

  // Stepping Stones: clear, settle and guard the far bank.
  3: (p) => {
    p.workerGoal = 7;
    p.wishes = [{ type: 'barracks' }];
    let crossed = false;
    return () => {
      const ready = p.army().length >= 9;
      if (p.done('clear')) p.wishes = [{ type: 'barracks' }, { type: 'depot', near: at(62, 41), radius: 7, workers: 3 }, { type: 'gunnest', near: at(70, 32), radius: 6 }];
      p.runBase();
      if (p.done('depot') && p.every(5)) {
        // Shift most Haulers to the castle.
        const castle = p.nodes('plastic').find((n) => n.type === 'toyCastle');
        const far = p.workers().filter((w) => w.x > 52);
        const home = p.workers().filter((w) => w.x <= 52 && w.activity !== 'building');
        if (castle && far.length < 5 && home.length > 2) p.session.issue({ type: 'gather', units: home.slice(0, 5 - far.length).map((w) => w.id), node: castle.id });
      }
      crossed ||= ready;
      const home = p.threat(at(12, 36), 14);
      if (!crossed) p.guard('main', at(24, 30), at(14, 36), 16);
      else if (home && p.done('depot')) p.send('main', home);
      else if (p.done('clear') || p.march('main', [at(30, 23), at(54, 21), at(62, 32)])) p.guard('main', at(68, 32), at(66, 37), 15);
    };
  },

  // The Garden Hose: stay just ahead of the column and wait for stragglers.
  4: (p) => () => {
    p.runField();
    const road = GARDEN_ROAD;
    const goal = road[road.length - 1];
    const trucks = [...p.state.units.values()].filter((u) => u.type === 'truck' && dist(u, goal) > 6);
    const squad = p.squad('main');
    if (!squad.length) return;
    if (!trucks.length) return p.guard('main', at(44, 64), centre(squad), 11);
    const last = trucks[trucks.length - 1];
    const danger = p.threat(centre(trucks), 14) ?? p.threat(centre(squad), 11);
    p.send('main', danger ?? ahead(road, last, p.health('main') < 0.6 || last.activity === 'idle' ? 3 : 9), 'attackMove', 3);
  },

  // Block Fort: one squad and one nest per gate, recruits to the weaker side.
  5: (p) => {
    p.workerGoal = 8;
    p.mix = { trooper: 3, lobber: 1.5, medic: 0.7 };
    const west = at(26.5, 43);
    const east = at(55.5, 43);
    p.wishes = [
      { type: 'gunnest', near: at(26.5, 44), radius: 5 },
      { type: 'gunnest', near: at(55.5, 44), radius: 5 },
      { type: 'depot', near: at(46, 68), radius: 8 },
      { type: 'gunnest', near: at(30, 44), radius: 7, count: 2 },
      { type: 'gunnest', near: at(52, 44), radius: 7, count: 2 },
    ];
    let split = false;
    return () => {
      if (!split) {
        split = true;
        p.assign('west', p.army().filter((u) => u.x < 41));
        p.assign('east', p.army().filter((u) => u.x >= 41));
      }
      p.recruitTo = p.squad('west').length <= p.squad('east').length ? 'west' : 'east';
      p.runBase();
      // Help the other side when this one is quiet.
      const w = p.threat(at(26.5, 38), 13);
      const e = p.threat(at(55.5, 38), 13);
      const inside = p.threat(at(41, 55), 14);
      p.send('west', w ?? inside ?? west);
      p.send('east', e ?? inside ?? east);
    };
  },

  // Under the Bench: hold the base, tech to a tank, break the plug, drive over.
  6: (p) => {
    p.workerGoal = 9;
    p.mix = { trooper: 3, medic: 0.6, lobber: 0.8, tank: 4 };
    p.wishes = [{ type: 'power' }, { type: 'workshop', radius: 14, workers: 3 }, { type: 'depot', near: at(20, 52), radius: 6 }, { type: 'power', count: 2 }];
    return () => {
      p.runBase(2);
      const tanks = p.own('tank');
      const mounds = p.antBuildings().filter((b) => b.type === 'mound');
      if (!tanks.length || (!p.done('mounds') && p.army().length < 8)) p.guard('main', at(18, 38), at(14, 46), 18);
      else if (!p.done('mounds')) {
        if (p.fighting('main')) p.send('main', p.threat(tanks[0], 12) ?? at(39, 34.5));
        else if (p.march('main', [at(28, 38), at(40, 34)]) && mounds.length) p.attack('main', mounds.sort((a, b) => dist(a, tanks[0]) - dist(b, tanks[0]))[0].id);
      } else p.march('main', [at(52, 34), at(70, 32)]);
    };
  },

  // Tall Grass: fast eyes first, then the squad walks to every pair that was seen.
  7: (p) => {
    p.workerGoal = 6;
    p.mix = { trooper: 3, scout: 1.5, medic: 0.6 };
    // Lookout points on the trails, about ten tiles short of each landmark.
    const sites = [at(18, 51), at(26, 17), at(86, 28), at(78, 49), at(49, 36)];
    const seen: Vec2[] = [];
    const looked = new Set<number>();
    let next = 0;
    return () => {
      const scouts = p.own('scout');
      p.mix = scouts.length >= 2 ? { trooper: 3, medic: 0.6 } : { trooper: 3, scout: 1.5, medic: 0.6 };
      if (p.army().length > 12) p.wishes = [{ type: 'gunnest', near: at(48, 58), radius: 6 }];
      p.runBase();
      p.assign('eyes', scouts);
      if (scouts.length && looked.size < sites.length) {
        const eye = scouts[0];
        if (dist(eye, sites[next]) < 3) looked.add(next);
        if (looked.has(next) || p.ants(eye, 6).length > 1) {
          // Seen enough, or chased off: try the next one and come back later.
          do next = (next + 1) % sites.length;
          while (looked.has(next) && looked.size < sites.length);
        }
        p.send('eyes', sites[next], 'move', 1);
      } else p.send('eyes', at(48, 62), 'move');
      // Someone is still out there: go round again.
      if (looked.size === sites.length && !p.done('find') && !p.strandedInSight().length && p.every(15)) looked.clear();
      const visible = p.strandedInSight();
      for (const u of visible) if (!seen.some((s) => dist(s, u) < 6)) seen.push({ x: u.x, y: u.y });
      const waiting = p.objective('find').markers;
      const open = seen.filter((s) => waiting.some((m) => dist(m, s) < 6));
      const home = p.threat(at(48, 66), 15);
      const walking = p.workers().filter((u) => u.tag === 'lost' && dist(u, at(48, 66)) > 14);
      for (const u of walking) if (u.activity === 'idle') p.session.issue({ type: 'move', units: [u.id], x: 48, y: 62 });
      if (walking.length) p.send('main', p.threat(centre(walking), 11) ?? centre(walking), 'attackMove', 2);
      else if (open.length && p.army().length >= 10 && !(home && p.squad('main').length < 14)) {
        const goal = open.sort((a, b) => dist(a, at(48, 60)) - dist(b, at(48, 60)))[0];
        p.send('main', p.threat(centre(p.squad('main').length ? p.squad('main') : [goal]), 10) ?? goal, 'attackMove', 1.5);
      } else p.guard('main', at(48, 58), at(48, 64), 17);
    };
  },

  // Sprinkler Surge: everyone up the hill, new Command Post, hold.
  8: (p) => {
    p.workerGoal = 6;
    p.reserve = 300;
    const ridge = at(76, 21);
    return () => {
      const settled = p.buildings('hq').some((b) => dist(b, ridge) < 14 && b.complete);
      if (settled) {
        p.reserve = 0;
        p.wishes = [{ type: 'barracks', near: at(74, 17), radius: 9 }, { type: 'gunnest', near: at(78, 28), radius: 6 }];
      } else if (p.squad('main').some((u) => dist(u, ridge) < 10) && !p.ants(ridge, 12).length) p.wishes = [{ type: 'hq', near: at(77, 19), radius: 9, workers: 5 }];
      const camp = p.hq();
      if (settled || p.time < 45) p.runBase();
      else {
        p.runField();
        p.build();
        // Haulers follow once the way is clear.
        for (const w of p.workers()) if (p.time > 45 && dist(w, ridge) > 12 && !w.orders.some((o) => o.kind === 'build' || o.kind === 'move')) p.session.issue({ type: 'move', units: [w.id], x: 74, y: 24 });
      }
      void camp;
      if (p.march('main', [at(48, 44), ridge])) p.guard('main', at(77, 24), ridge, 18);
    };
  },

  // Compost Corner: take the sites one by one, leave a nest and a squad at each.
  9: (p) => {
    p.workerGoal = 9;
    p.mix = { trooper: 3, medic: 0.6, lobber: 1, sprayer: 1.2 };
    const sites = [
      { id: 'coffee', post: at(17, 52), nest: at(13, 60) },
      { id: 'eggshell', post: at(48, 11), nest: at(53, 14) },
      { id: 'apple', post: at(86, 54), nest: at(90, 62) },
    ];
    return () => {
      const held = sites.filter((s) => p.zone(s.id).owner === 'player');
      p.wishes = [
        { type: 'power' },
        ...held.map((s) => ({ type: 'gunnest' as const, near: s.nest, radius: 6 })),
        { type: 'depot', near: at(56, 59), radius: 6 },
      ];
      p.runBase();
      for (const s of held) if (!p.squad(s.id).length && p.squad('main').length > 9) p.detach('main', s.id, 4);
      for (const s of sites) {
        if (p.squad(s.id).length) p.guard(s.id, s.post, s.post, 12);
        if (p.squad(s.id).length < 5 && held.includes(s) && held.length === 3) p.detach('main', s.id, 1);
      }
      const goal = sites.find((s) => p.zone(s.id).owner !== 'player');
      const trouble = sites.find((s) => p.threat(s.post, 12) && held.includes(s));
      const home = p.threat(at(50, 50), 16);
      const strong = p.squad('main').length >= 8;
      if (home) p.send('main', home);
      else if (trouble) p.send('main', trouble.post);
      else if (goal && strong) p.send('main', goal.post);
      else p.guard('main', at(50, 43), at(50, 50), 16);
    };
  },

  // The Rescue Run: nearest group first, then the two others, then the boat.
  10: (p) => {
    let leg = 0;
    const route = [at(30, 70), at(55, 68), at(55, 60), at(38, 55), at(55, 57), at(72, 59), at(88, 60), at(72, 58), at(72, 46), at(60, 41), at(28, 41), at(24, 26), at(24, 20), at(50, 22), at(64, 26), at(80, 25), at(88, 20), at(98, 12)];
    return () => {
      p.runField();
      const squad = p.squad('main');
      if (!squad.length) return;
      const danger = p.threat(centre(squad), 11);
      if (danger) return p.send('main', danger);
      const friend = p.strandedInSight().find((u) => squad.some((v) => dist(u, v) < 15));
      if (friend) return p.send('main', friend, 'attackMove', 1);
      const rested = p.health('main') > 0.75 || !squad.some((u) => u.type === 'medic');
      if (p.at('main', route[leg], 5, 0.8) && rested && leg < route.length - 1) leg++;
      p.send('main', route[leg], 'attackMove', 3.5);
    };
  },

  // Planter Pass: gather an army, take both gaps, hold them until the column is home.
  11: (p) => {
    p.workerGoal = 10;
    p.mix = { trooper: 3, medic: 0.6, lobber: 1.2, sprayer: 1, tank: 2 };
    return () => {
      const south = p.zone('south').owner === 'player';
      const north = p.zone('north').owner === 'player';
      p.wishes = [
        { type: 'power' },
        ...(south ? [{ type: 'gunnest' as const, near: at(24, 54), radius: 6 }] : []),
        { type: 'depot', near: at(61, 85), radius: 6 },
        { type: 'workshop', radius: 14, workers: 3 },
        ...(south ? [{ type: 'zapper' as const, near: at(31, 54), radius: 6 }] : []),
        ...(north ? [{ type: 'gunnest' as const, near: at(71, 37), radius: 6 }] : []),
      ];
      p.runBase(1);
      if (south && p.squad('main').length > 14 && p.squad('gap').length < 6) p.detach('main', 'gap', 6 - p.squad('gap').length);
      if (p.squad('gap').length) p.guard('gap', at(28, 55), at(28, 55), 12);
      const home = p.threat(at(56, 77), 15);
      const size = p.squad('main').length;
      const column = [...p.state.units.values()].filter((u) => u.faction === 'ally' && dist(u, at(48, 72)) > 14);
      if (home && !north) p.send('main', home);
      else if (!south) size >= 12 || p.fighting('main') ? p.send('main', p.threat(at(28, 57), 9) ?? at(28, 58)) : p.guard('main', at(44, 71), at(54, 76), 18);
      else if (!north) {
        if (size < 13) p.guard('main', at(30, 52), at(28, 57), 14);
        else if (p.march('main', [at(30, 50), at(54, 46), at(72, 38)])) p.send('main', at(74, 31));
      }
      else if (column.length) p.send('main', p.threat(centre(column), 14) ?? p.threat(at(74, 30), 14) ?? ahead([at(86, 5), at(84, 14), at(76, 22), at(74, 31), at(66, 42), at(46, 47), at(32, 52), at(28, 60), at(48, 72)], column[column.length - 1], 7));
      else p.guard('main', at(74, 29), at(74, 30), 15);
    };
  },

  // Backyard After Dark: four lights, a ring of guns, two patrols and a reserve.
  12: (p) => {
    p.workerGoal = 9;
    p.mix = { trooper: 3, medic: 0.6, lobber: 1, sprayer: 1.2, tank: 1.5 };
    const lights = [at(43, 30), at(56, 44), at(43, 58), at(29, 46)];
    p.wishes = [
      ...lights.map((near) => ({ type: 'lightpost' as const, near, radius: 5, workers: 1 })),
      { type: 'gunnest', near: at(43, 34), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'gunnest', near: at(53, 44), radius: 5 },
      { type: 'gunnest', near: at(33, 48), radius: 5 },
      { type: 'zapper', near: at(43, 54), radius: 5 },
      { type: 'workshop', radius: 14, workers: 3 },
    ];
    return () => {
      p.runBase();
      const middle = at(43, 40);
      const threat = p.threat(at(43, 45), 22);
      const next = p.state.waves[0];
      // Stand between the base and the announced side.
      const post = next ? { x: 43 + Math.max(-9, Math.min(9, (next.x - 43) * 0.3)), y: 45 + Math.max(-9, Math.min(9, (next.y - 45) * 0.3)) } : middle;
      if (p.squad('main').length > 14 && p.squad('patrol').length < 4) p.detach('main', 'patrol', 4 - p.squad('patrol').length, 'trooper');
      p.send('main', threat ?? post);
      const patrol = p.squad('patrol');
      if (patrol.length && patrol.every((u) => u.orders[0]?.kind !== 'patrol' && u.activity === 'idle')) p.session.issue({ type: 'patrol', units: patrol.map((u) => u.id), x: patrol[0].x > 43 ? 31 : 55, y: patrol[0].x > 43 ? 34 : 55 });
    };
  },

  // The Anthill: guns at home, then one door after the other around the hill.
  13: (p) => {
    p.workerGoal = 11;
    p.mix = { trooper: 3, medic: 0.8, lobber: 1.4, sprayer: 1, tank: 2.5 };
    p.wishes = [
      { type: 'gunnest', near: at(44, 76), radius: 6 },
      { type: 'gunnest', near: at(62, 77), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'power', count: 2 },
      { type: 'zapper', near: at(52, 75), radius: 6 },
      { type: 'depot', near: at(60, 91), radius: 6 },
    ];
    const home = at(52, 77);
    const doors = [
      { id: 'west', path: [at(34, 72), at(21, 58), at(17, 46)], spot: at(12, 41) },
      { id: 'east', path: [at(72, 80), at(86, 76)], spot: at(94, 73) },
      { id: 'north', path: [at(86, 77), at(98, 58), at(99, 40), at(97, 28)], spot: at(95, 17) },
    ];
    return () => {
      p.runBase(1);
      const door = doors.find((d) => !p.done(d.id));
      const threat = p.threat(home, 20);
      if (!door) return p.guard('main', home, home, 20);
      const size = p.squad('main').length;
      const out = size > 0 && dist(centre(p.squad('main')), home) > 22;
      if (!out && (size < 16 || threat)) return p.send('main', threat ?? home);
      if (size < 7) return p.send('main', home, 'move');
      if (!p.march('main', door.path)) return;
      const target = p.antBuildings().find((b) => dist(b, door.spot) < 8);
      const near = p.threat(door.spot, 10);
      if (target && !near) p.attack('main', target.id);
      else p.send('main', near ?? door.spot);
    };
  },

  // The Long Siege: a small home guard behind guns, everyone else to the terrace.
  14: (p) => {
    p.workerGoal = 12;
    p.mix = { trooper: 3, medic: 0.8, lobber: 1.6, sprayer: 1, tank: 1.5 };
    p.recruitTo = 'forward';
    p.wishes = [
      { type: 'gunnest', near: at(16, 27), radius: 6 },
      { type: 'gunnest', near: at(97, 35), radius: 5, count: 2 },
      { type: 'gunnest', near: at(24, 32), radius: 6 },
      { type: 'depot', near: at(23, 47), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'zapper', near: at(96, 40), radius: 6 },
    ];
    const terrace = at(95, 36);
    const yard = at(18, 31);
    let sorted = false;
    return () => {
      if (!sorted) {
        sorted = true;
        p.assign('home', p.army().filter((u) => u.x < 50));
        p.assign('forward', p.army().filter((u) => u.x >= 50));
      }
      p.runBase(1);
      if (p.squad('home').length < 6 && p.time > 60) {
        const near = p.squad('forward').filter((u) => u.x < 40);
        if (near.length) p.assign('home', near.slice(0, 1));
      }
      p.guard('home', yard, at(16, 37), 19);
      p.guard('forward', terrace, at(94, 38), 17);
    };
  },

  // The Nest Gate: fortify, build the big army, march once, stay in the circle.
  15: (p) => {
    p.workerGoal = 14;
    p.armyGoal = 52;
    p.mix = { trooper: 3, medic: 0.8, lobber: 1.5, sprayer: 1.2, tank: 2.5 };
    p.wishes = [
      { type: 'gunnest', near: at(28, 70), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'gunnest', near: at(20, 68), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'zapper', near: at(26, 72), radius: 7 },
      { type: 'depot', near: at(33, 81), radius: 6 },
      { type: 'gunnest', near: at(33, 74), radius: 6 },
      { type: 'barracks', count: 2 },
    ];
    const yard = at(28, 72);
    const gate = at(98, 24);
    let marching = false;
    return () => {
      p.recruitTo = marching && p.squad('home').length < 8 ? 'home' : 'main';
      p.runBase(2);
      const size = p.squad('main').length;
      if (!marching && p.done('army') && p.done('tanks') && size >= 26 && !p.threat(yard, 18)) {
        marching = true;
        p.detach('main', 'home', 4, 'trooper');
      }
      if (marching && size < 9) marching = false;
      p.guard('home', yard, at(22, 78), 20);
      if (!marching) return p.guard('main', yard, at(24, 76), 22);
      if (!p.march('main', [at(46, 56), at(66, 47), at(84, 35)], { rest: 0.75 })) return;
      p.send('main', p.threat(gate, 11) ?? gate);
    };
  },
};
