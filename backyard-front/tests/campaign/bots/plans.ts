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
      if (p.done('clear')) p.wishes = [{ type: 'barracks' }, { type: 'depot', near: at(62, 41), radius: 7, workers: 3 }, { type: 'gunnest', near: at(70, 32), radius: 6 }, { type: 'tower', near: at(72, 28), radius: 5 }];
      p.runBase();
      if (p.done('depot') && p.every(5)) {
        // Shift most Haulers to the castle.
        const castle = p.nodes('plastic').find((n) => n.type === 'toyCastle');
        const far = p.workers().filter((w) => w.x > 52);
        const home = p.workers().filter((w) => w.x <= 52 && w.activity !== 'building');
        if (castle && far.length < 5 && home.length > 2) p.session.issue({ type: 'gather', units: home.slice(0, 5 - far.length).map((w) => w.id), node: castle.id });
      }
      crossed ||= ready;
      if (p.thorough && p.done('depot') && !p.done('burrow') && p.army().length >= 12) {
        const door = p.antBuildings().find((b) => b.type === 'burrow');
        const guards = p.threat(at(79, 13), 9);
        if (guards || !door) return p.send('main', guards ?? at(78, 16));
        return p.attack('main', door.id);
      }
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
      { upgrade: 'locker' },
      { type: 'tower', near: at(26.5, 33), radius: 5 },
      { type: 'tower', near: at(55.5, 33), radius: 5 },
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
    p.wishes = [{ type: 'power' }, { type: 'workshop', radius: 14, workers: 3 }, { type: 'depot', near: at(20, 52), radius: 6 }, { type: 'power', count: 2 }, { upgrade: 'locker' }];
    p.dozerGoal = 0;
    return () => {
      if (p.buildings('workshop').length) p.dozerGoal = 1;
      p.runBase(2);
      const tanks = p.own('tank');
      const mounds = p.antBuildings().filter((b) => b.type === 'mound');
      const dozer = p.own('dozer')[0];
      // The dozer shovels while the tank keeps the far side busy.
      if (dozer && tanks.length && !p.done('mounds') && mounds.length && p.at('main', at(40, 34)) && !dozer.orders.some((o) => o.kind === 'clear')) p.session.issue({ type: 'clear', units: [dozer.id], target: mounds[0].id });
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
    p.scrapGoal = 1;
    const sites = [at(18, 51), at(26, 17), at(86, 28), at(78, 49), at(49, 36)];
    const seen: Vec2[] = [];
    const looked = new Set<number>();
    let next = 0;
    return () => {
      const scouts = p.own('scout');
      p.mix = scouts.length >= 2 ? { trooper: 3, medic: 0.6 } : { trooper: 3, scout: 1.5, medic: 0.6 };
      const can = at(46, 26);
      const salvaging = p.thorough && !p.done('salvage') && p.army().length >= 12;
      if (salvaging && p.at('main', can, 6) && !p.threat(can, 12)) p.wishes = [{ type: 'depot', near: at(47, 24), radius: 5, workers: 2 }];
      else if (p.army().length > 12) p.wishes = [{ type: 'gunnest', near: at(48, 58), radius: 6 }];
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
      if (salvaging) {
        // First the wreck at the watering can, then the search.
        const main = p.squad('main');
        const wreck = p.nodes('plastic').find((n) => dist(n, can) < 6);
        p.send('main', p.threat(can, 12) ?? p.threat(centre(main), 9) ?? can);
        if (p.at('main', can, 6) && !p.threat(can, 12) && wreck) {
          const depot = p.buildings('depot').some((b) => b.complete && dist(b, can) < 7);
          const haulers = [...p.own('scrapHauler'), ...p.workers().filter((w) => dist(w, can) < 9)];
          if (depot && p.every(3)) for (const h of haulers) if (!['gathering', 'returning'].includes(h.activity) || (h.type === 'scrapHauler' && !h.carrying && dist(h, can) > 12)) p.session.issue({ type: 'gather', units: [h.id], node: wreck.id });
        }
        return;
      }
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
        p.scrapGoal = 1;
        p.wishes = [{ type: 'barracks', near: at(74, 17), radius: 9 }, { upgrade: 'annex' }, { type: 'bunker', near: at(78, 27), radius: 6, workers: 4 }, { type: 'gunnest', near: at(74, 25), radius: 6 }];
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
    const amber = at(66, 77);
    return () => {
      const held = sites.filter((s) => p.zone(s.id).owner === 'player');
      p.wishes = [
        { type: 'power' },
        { upgrade: 'locker' as const },
        ...held.map((s) => ({ type: 'gunnest' as const, near: s.nest, radius: 6 })),
        { type: 'depot', near: at(56, 59), radius: 6 },
      ];
      p.runBase();
      // A few soldiers keep the neighbours' crumbs safe.
      const guarding = p.objective('amber').status === 'active' && p.time > 70;
      if (guarding && p.squad('amber').length < 5 && p.squad('main').length > 6) p.detach('main', 'amber', 1, 'trooper');
      if (guarding) p.guard('amber', amber, amber, 14);
      else if (p.squad('amber').length) p.assign('main', p.squad('amber'));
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
    p.mix = { trooper: 3, medic: 0.6, lobber: 1.2, sprayer: 1, tank: 1.5, halftrack: 1.2, buggy: 0.5 };
    return () => {
      const south = p.zone('south').owner === 'player';
      const north = p.zone('north').owner === 'player';
      p.wishes = [
        { type: 'power' },
        ...(south ? [{ type: 'gunnest' as const, near: at(24, 54), radius: 6 }] : []),
        { type: 'depot', near: at(61, 85), radius: 6 },
        { type: 'workshop', radius: 14, workers: 3 },
        { upgrade: 'annex' as const },
        ...(south ? [{ type: 'bunker' as const, near: at(27, 54), radius: 5 }] : []),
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
    p.mix = { trooper: 3, medic: 0.6, lobber: 1, sprayer: 1.2, tank: 1, halftrack: 1.2 };
    const lights = [at(43, 30), at(56, 44), at(43, 58), at(29, 46)];
    p.wishes = [
      ...lights.map((near) => ({ type: 'lightpost' as const, near, radius: 5, workers: 1 })),
      { type: 'gunnest', near: at(43, 34), radius: 6 },
      { type: 'zapper', near: at(43, 53), radius: 5 },
      { upgrade: 'mast' },
      { upgrade: 'skyZapper' },
      { type: 'power', count: 2 },
      { type: 'gunnest', near: at(53, 44), radius: 5 },
      { type: 'gunnest', near: at(33, 48), radius: 5 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'zapper', near: at(43, 34), radius: 7 },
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
    p.mix = { trooper: 3, medic: 0.8, lobber: 1, sprayer: 1, tank: 2, mortar: 1.6, helicopter: 0.5, buggy: 0.4 };
    p.wishes = [
      { type: 'gunnest', near: at(44, 76), radius: 6 },
      { type: 'gunnest', near: at(62, 77), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'power', count: 2 },
      { upgrade: 'gearworks' },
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
      const look = p.objective('look');
      if (p.thorough && look.status === 'active' && p.squad('air').length) p.send('air', at(56, 44), 'move', 1);
      else p.flyAlong('main');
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
    p.mix = { trooper: 3, medic: 0.8, lobber: 1.6, sprayer: 1, tank: 1, halftrack: 1, popbot: 0.6 };
    p.recruitTo = 'forward';
    p.dozerGoal = 1;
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
      p.layPads([at(104, 41), at(94, 25), at(107, 42), at(94, 22)]);
      if (!p.plugTunnels('home')) p.guard('home', yard, at(16, 37), 19);
      if (!p.plugTunnels('forward')) p.guard('forward', terrace, at(94, 38), 17);
    };
  },

  // The Nest Gate: fortify, build the big army, march once, stay in the circle.
  15: (p) => {
    p.workerGoal = 14;
    p.armyGoal = 52;
    p.mix = { trooper: 3, medic: 0.8, lobber: 1.2, sprayer: 1.2, tank: 2, halftrack: 1, mortar: 1, buggy: 0.4 };
    p.wishes = [
      { type: 'gunnest', near: at(28, 70), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'gunnest', near: at(20, 68), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'zapper', near: at(26, 72), radius: 7 },
      { type: 'depot', near: at(33, 81), radius: 6 },
      { upgrade: 'gearworks' },
      { type: 'gunnest', near: at(33, 74), radius: 6 },
      { type: 'barracks', count: 2 },
      { upgrade: 'mast' },
      { type: 'bunker', near: at(25, 70), radius: 8 },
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
      if (!p.plugTunnels('home')) p.guard('home', yard, at(22, 78), 20);
      if (!marching) return p.plugTunnels('main') ? undefined : p.guard('main', yard, at(24, 76), 22);
      if (p.thorough) {
        // Close both side doors on the way.
        const doors = [
          { id: 'mulch', path: [at(46, 56), at(48, 36), at(48, 22)], spot: at(47, 15) },
          { id: 'stones', path: [at(50, 58), at(84, 60), at(98, 72)], spot: at(103, 73) },
        ];
        const door = doors.find((d) => !p.done(d.id));
        if (door) {
          if (!p.march('main', door.path, { rest: 0.6 })) return;
          const b = p.antBuildings().find((x) => dist(x, door.spot) < 8);
          const near = p.threat(door.spot, 10);
          return b && !near ? p.attack('main', b.id) : p.send('main', near ?? door.spot);
        }
      }
      if (!p.march('main', [at(46, 56), at(66, 47), at(84, 35)], { rest: 0.75 })) return;
      p.send('main', p.threat(gate, 11) ?? gate);
    };
  },

  // Do Not Wake Them: tiptoe from pair to pair, pull the chain, run.
  16: (p) => {
    const rounds = [
      { who: at(5, 17), path: [at(9, 54), at(9, 44), at(10, 36), at(11, 28), at(11, 21), at(7, 18)] },
      { who: at(68, 60), path: [at(11, 22), at(11, 28), at(10, 36), at(9, 44), at(10, 56), at(24, 59), at(36, 59), at(48, 60), at(60, 61), at(67, 61)] },
      { who: at(95, 36), path: [at(74, 60), at(83, 60), at(84, 53), at(86, 47), at(91, 42), at(94, 38)] },
    ];
    let round = 0;
    let quiet = 0;
    return () => {
      p.runField();
      if (p.done('lamp')) {
        // Down to the gap between the shelves, wait for the tanks, then home together.
        if (!p.march('main', [at(84, 17), at(88, 26), at(89, 40), at(85, 48), at(82, 59)], { key: 'gap', mode: 'move', share: 0.5 })) return;
        const c = centre(p.squad('main'));
        const near = p.threat(c, 9);
        if (near) quiet = p.time;
        if (p.time - quiet < 5) return p.send('main', near ?? c);
        return void p.march('main', [at(60, 60), at(38, 60), at(20, 60), at(8, 61)], { key: 'home', share: 0.6 });
      }
      const awake = p.threat(centre(p.squad('main')), 8);
      if (awake) return p.send('main', awake);
      if (round < rounds.length) {
        if (p.march('main', rounds[round].path, { key: `r${round}`, mode: 'move' })) round++;
        return;
      }
      p.march('main', [at(92, 30), at(88, 25), at(84, 17), at(83, 12)], { key: 'lamp', mode: 'move' });
    };
  },

  // Mowing Day: Skaters fetch the lookouts, guns along the patio do the rest.
  17: (p) => {
    p.workerGoal = 10;
    p.scrapGoal = 2;
    p.mix = { trooper: 3, medic: 0.6, lobber: 1.2, sprayer: 1.4, tank: 1.4, halftrack: 1 };
    p.wishes = [
      { type: 'gunnest', near: at(50, 63), radius: 5 },
      { type: 'gunnest', near: at(60, 63), radius: 5 },
      { type: 'workshop', near: at(70, 74), radius: 12, workers: 3 },
      { type: 'zapper', near: at(55, 63), radius: 5 },
      { type: 'gunnest', near: at(38, 64), radius: 6 },
      { type: 'gunnest', near: at(72, 64), radius: 6 },
      { type: 'zapper', near: at(44, 64), radius: 7 },
      { type: 'barracks', count: 2 },
    ];
    // The near camps first; the far one only when there is time for it.
    const camps = [
      { path: [at(34, 52), at(24, 38), at(20, 23)], before: 262 },
      { path: [at(78, 52), at(88, 42), at(90, 33)], before: 378 },
    ];
    const step = at(54, 65);
    let camp = 0;
    return () => {
      p.runBase(1);
      const due = p.state.hazards.find((h) => h.phase === 'warning' || h.phase === 'running');
      const clear = (y: number) => !due || Math.abs(y - due.path[0].y) > 8 || due.eta > 14;
      // Whoever was set free walks home at once.
      const saved = p.army().filter((u) => u.tag === 'lookouts');
      if (saved.length) p.assign('saved', saved);
      p.send('saved', at(54, 67), 'move');
      if (due && p.every(2)) {
        const lane = due.path[0].y;
        const caught = p.gatherers().filter((u) => Math.abs(u.y - lane) < 7.5 && due.eta < 12);
        if (caught.length) p.session.issue({ type: 'move', units: caught.map((u) => u.id), x: 54, y: 67 });
      }
      const c = camps[camp];
      if (c && p.time > c.before - 25) camp++;
      else if (c) {
        if (!p.squad('party').length && p.squad('main').length >= 9) p.detach('main', 'party', 9);
        const party = p.squad('party');
        const middle = party.length ? centre(party) : at(0, 0);
        if (party.length && !clear(middle.y)) p.send('party', at(middle.x, due!.path[0].y + 12), 'move');
        else if (party.length && p.march('party', c.path, { key: `camp${camp}` })) {
          const lost = p.strandedInSight().find((u) => dist(u, middle) < 14);
          if (lost) p.send('party', lost, 'move', 1);
          else camp++;
        }
      }
      if (!c && p.squad('party').length) p.assign('main', p.squad('party'));
      p.guard('main', step, at(54, 72), due && due.path[0].y > 45 ? 14 : 18);
    };
  },

  // The Dark Below: down past both larders, one look, then out by the short way.
  18: (p) => {
    const down = [at(12, 66), at(16, 55), at(27, 48), at(40, 50), at(52, 46.4), at(62, 55), at(74, 65), at(83, 69)];
    const deep = [at(74, 65), at(62, 55), at(52, 47), at(56, 34), at(58, 20), at(70, 20), at(84, 20)];
    const home = [at(70, 20), at(58, 18), at(56, 34), at(53, 46), at(62, 55), at(74, 65), at(80, 69), at(66, 76), at(48, 78), at(30, 82), at(13, 79)];
    let cleared = false;
    return () => {
      p.runField();
      const dozer = p.own('dozer')[0];
      if (dozer && !p.squad('dig').length) p.assign('dig', [dozer]);
      const mound = [...p.state.buildings.values()].find((b) => b.tag === 'shortcut');
      if (dozer && mound && p.every(2) && dozer.activity !== 'clearing' && !dozer.orders.some((o) => o.kind === 'clear')) p.session.issue({ type: 'clear', units: [dozer.id], target: mound.id });
      if (!mound) cleared = true;
      if (p.done('deep') && !p.done('sketch')) return;
      if (p.done('sketch')) {
        const c = centre(p.squad('main'));
        if (p.ants(c, 6).length > 2) return p.send('main', p.threat(c, 6) ?? c);
        return void p.march('main', cleared ? home : [...deep].reverse().slice(1, 5).concat([at(40, 50), at(28, 48), at(16, 55), at(12, 66), at(13, 79)]), { key: 'home', mode: 'move', share: 0.5 });
      }
      if (dozer && p.every(3) && !mound) p.send('dig', at(16, 78), 'move');
      if (!p.done('prisoners')) return void p.march('main', down, { key: 'down', rest: 0.8 });
      p.march('main', deep, { key: 'deep', rest: 0.85 });
    };
  },

  // The Quiet Colony: lamps at home, then a lamp next to every cap.
  19: (p) => {
    p.workerGoal = 10;
    p.dozerGoal = 1;
    p.mix = { trooper: 2.4, sprayer: 2.4, medic: 0.8, lobber: 1.6, tank: 1, mortar: 1 };
    const caps = [
      { id: 'east', spot: at(95.5, 28.5), path: [at(74, 58), at(84, 46), at(91, 37)], lamp: at(92, 35) },
      { id: 'west', spot: at(17.5, 23.5), path: [at(40, 58), at(28, 44), at(21, 32)], lamp: at(21, 30) },
      { id: 'north', spot: at(56.5, 10.5), path: [at(56, 50), at(60, 36), at(57, 20)], lamp: at(57, 17) },
    ];
    const home = at(57, 66);
    return () => {
      const cap = caps.find((c) => !p.done(c.id));
      const size = p.squad('main').length;
      const there = !!cap && size > 0 && dist(centre(p.squad('main')), cap.spot) < 14;
      p.wishes = [
        ...(there ? [{ type: 'lightpost' as const, near: cap.lamp, radius: 5, workers: 1 }] : []),
        { type: 'lightpost', near: at(46, 63), radius: 5, workers: 1 },
        { type: 'lightpost', near: at(68, 63), radius: 5, workers: 1 },
        { type: 'gunnest', near: at(57, 65), radius: 5 },
        { type: 'zapper', near: at(48, 65), radius: 5 },
        { type: 'zapper', near: at(66, 65), radius: 5 },
        { type: 'workshop', near: at(58, 80), radius: 14, workers: 3 },
        { upgrade: 'gearworks' },
        { type: 'power', count: 2 },
        { type: 'depot', near: at(29, 61), radius: 6 },
        { type: 'gunnest', near: at(48, 66), radius: 6 },
        { type: 'gunnest', near: at(66, 66), radius: 6 },
      ];
      p.runBase(2);
      const threat = p.threat(home, 20);
      if (p.thorough && !p.done('lamplighters') && p.squad('main').length >= 14 && !threat) {
        if (p.march('main', [at(40, 68), at(22, 73), at(14, 74)], { key: 'lamps' })) p.send('main', p.strandedInSight()[0] ?? at(13, 74), 'move', 1);
        return;
      }
      if (!cap) return p.guard('main', home, home, 20);
      const out = size > 0 && dist(centre(p.squad('main')), home) > 24;
      if (!out && (size < 18 || threat)) return p.send('main', threat ?? home);
      if (size < 8) return p.send('main', home, 'move');
      if (!p.march('main', cap.path, { rest: 0.6 })) return;
      const target = [...p.state.buildings.values()].find((b) => b.type === 'sporecap' && dist(b, cap.spot) < 6);
      const near = p.threat(cap.spot, 9);
      if (target?.shut && !p.session.sim.supportBlocker('flare') && p.state.economy.power >= 25) p.session.issue({ type: 'support', support: 'flare', x: cap.spot.x, y: cap.spot.y });
      if (target && !target.shut && !near) p.attack('main', target.id);
      else p.send('main', near ?? cap.path[2]);
    };
  },

  // The Last Light: three parts, then a slow walk beside the mower.
  20: (p) => {
    p.workerGoal = 12;
    p.scrapGoal = 1;
    p.dozerGoal = 1;
    p.armyGoal = 46;
    p.mix = { trooper: 3, sprayer: 2, medic: 0.8, lobber: 1.4, tank: 2, mortar: 1, halftrack: 1 };
    const home = at(23, 67);
    const parts = [
      { id: 'plug', path: [at(16, 50), at(14, 38), at(22, 33)], spot: at(24, 21) },
      { id: 'fuel', path: [at(44, 64), at(66, 64), at(82, 73)], spot: at(96, 73) },
      { id: 'cord', path: [at(42, 55), at(46, 46), at(58, 34), at(62, 26)], spot: at(62, 17.5) },
    ];
    return () => {
      p.wishes = [
        { type: 'gunnest', near: at(28, 67), radius: 6 },
        { type: 'lightpost', near: at(33, 66), radius: 6, workers: 1 },
        { type: 'workshop', radius: 14, workers: 3 },
        { type: 'zapper', near: at(30, 68), radius: 6 },
        { type: 'power', count: 2 },
        { upgrade: 'annex' },
        { type: 'gunnest', near: at(20, 66), radius: 6 },
        { upgrade: 'gearworks' },
        { type: 'depot', near: at(44, 72), radius: 6 },
        { type: 'barracks', count: 2 },
        { upgrade: 'mast' },
        { type: 'zapper', near: at(22, 68), radius: 6 },
      ];
      p.runBase(2);
      const size = p.squad('main').length;
      const mower = p.state.hazards[0];
      if (mower.phase !== 'idle') {
        const c = { x: mower.x, y: mower.y };
        const near = p.threat(c, 9);
        const ahead = { x: c.x + Math.cos(mower.facing) * 2 - Math.sin(mower.facing) * 6, y: c.y + Math.sin(mower.facing) * 2 + Math.cos(mower.facing) * 6 };
        return p.send('main', near ?? ahead, 'attackMove', 4);
      }
      const threat = p.threat(home, 20);
      const part = parts.find((x) => !p.done(x.id));
      if (!part) return p.guard('main', home, home, 20);
      const out = size > 0 && dist(centre(p.squad('main')), home) > 26;
      if (!out && (size < 18 || threat)) return p.send('main', threat ?? home);
      if (size < 8) return p.send('main', home, 'move');
      if (!p.march('main', part.path, { rest: 0.6 })) return;
      const near = p.threat(part.spot, 9);
      if (p.thorough && part.id === 'cord' && !p.done('cap')) {
        const bulb = at(67.5, 14.5);
        const cap = [...p.state.buildings.values()].find((b) => b.tag === 'cap');
        if (cap?.shut && p.at('main', at(67, 21), 9) && !p.session.sim.supportBlocker('flare')) p.session.issue({ type: 'support', support: 'flare', ...bulb });
        if (cap && !cap.shut && !near) return p.attack('main', cap.id);
        if (cap) return p.send('main', near ?? at(67, 21));
      }
      p.send('main', near ?? part.spot);
    };
  },

  // Wrong Colour: hold the base, take both supply points, then the doorstep.
  21: (p) => {
    p.workerGoal = 11;
    p.scrapGoal = 1;
    p.armyGoal = 44;
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2, medic: 0.8, marksman: 1, tank: 1, lobber: 0.6 };
    p.patient = true;
    p.wishes = [
      { upgrade: 'locker' },
      { type: 'power' },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'gunnest', near: at(29, 66), radius: 6 },
      { type: 'barracks', count: 2 },
      { type: 'power', count: 2 },
    ];
    return conquest(p, {
      home: at(23, 62),
      min: 14,
      stages: () => [
        { done: () => p.done('supply') || p.zone('tap').owner === 'player', path: [at(32, 50)], spot: at(37, 41) },
        { done: () => p.done('supply') || p.zone('herbs').owner === 'player', path: [at(50, 66), at(68, 60)], spot: at(79, 54) },
        ...(p.thorough ? [{ done: () => p.done('lookouts'), path: [at(90, 50)], spot: at(95, 46), lost: true }] : []),
        { done: () => p.done('conquer'), min: 22, path: [at(76, 52), at(84, 36)], spot: at(84, 9) },
      ],
    });
  },

  // Mind Your Step: Sweepers one stretch ahead, the escort at the last clean spot.
  22: (p) => {
    const road = [at(18, 28), at(23, 28.5), at(29, 28), at(35, 30), at(42, 31), at(50, 29), at(56, 28), at(63, 28), at(70, 30), at(76, 31), at(82, 30), at(88, 29), at(95, 28), at(102, 28), at(110, 29), at(117, 29)];
    let k = 0;
    let hold = 0;
    /** The trucks must not be left behind. */
    const trucks = () => [...p.state.units.values()].filter((u) => u.type === 'truck').map((u) => u.x);
    const lead = () => (p.time < 72 ? 40 : Math.max(...trucks()) + 7);
    return () => {
      p.runField();
      if (p.squad('sweep').length < p.own('sweeper').length) p.assign('sweep', p.own('sweeper'));
      const van = p.squad('main');
      if (!van.length) return;
      const c = centre(van);
      const crew = p.squad('sweep');
      const cargo = trucks().length ? at(Math.max(...trucks()), 29) : c;
      const near = p.threat(c, 13) ?? p.threat(crew.length ? centre(crew) : c, 10) ?? p.threat(cargo, 12);
      const post = p.strongpoint(c, 15, ['gunnest']);
      if (near || post) {
        hold = p.time + 3;
        p.send('sweep', road[Math.max(0, k - 1)], 'move', 2);
        // Marksmen, rockets and Dash reach further than anybody posted here.
        const open = p.mines(near ?? post!, 60).some((m) => dist(m, c) < 12 && m.x > c.x - 1);
        if (near && !open) p.send('main', near);
        else if (near) {
          const guns = van.filter((u) => u.type === 'dash' || u.type === 'marksman');
          const foe = p.ants(c, 16).sort((a, b) => dist(a, c) - dist(b, c))[0];
          if (guns.length && foe && p.every(1)) p.session.issue({ type: 'attack', units: guns.map((u) => u.id), target: foe.id });
          else p.send('main', road[k], 'attackMove', 3);
        }
        else if (!open) p.attack('main', post!.id);
        else p.send('main', road[k], 'attackMove', 3);
        if (!open || near) return;
      }
      while (k && road[k].x > lead()) k--;
      if (p.time < hold || (p.health('main') < 0.75 && van.some((u) => u.type === 'medic'))) return p.send('main', road[k], 'attackMove', 3);
      if (p.thorough && k >= 9 && !p.done('sergeant')) {
        if (!p.sweep('sweep', at(71, 41), 8)) return;
        return p.send('main', p.strandedInSight()[0] ?? at(70, 44), 'move', 1);
      }
      if (k >= road.length - 1) return p.send('main', road[k]);
      const cap = p.mines(road[k + 1], 7)[0];
      if (!p.squad('sweep').length && cap && p.time > 72) {
        // Nobody left who knows how: somebody has to put a foot on it.
        const brave = van.find((u) => u.type === 'trooper') ?? van[0];
        if (p.every(3)) p.session.issue({ type: 'move', units: [brave.id], x: cap.x, y: cap.y });
        return;
      }
      const swept = road[k + 1].x < lead() + 4 && p.sweep('sweep', road[k + 1], 5.5);
      p.send('main', road[k], 'attackMove', 3);
      if (swept && p.at('main', road[k], 5)) k++;
    };
  },

  // Breakfast War: the sink, the table, the fridge, and the main base last.
  23: (p) => {
    p.workerGoal = 13;
    p.scrapGoal = 1;
    p.armyGoal = 52;
    p.heroes = ['sprue', 'mold', 'dash'];
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2, medic: 0.8, thumper: 1.2, sprayer: 0.6, tank: 1.4 };
    p.wishes = [
      { type: 'gunnest', near: at(89, 66), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'zapper', near: at(92, 65), radius: 6 },
      { type: 'barracks', count: 2 },
      { type: 'gunnest', near: at(96, 62), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'depot', near: at(80, 72), radius: 6 },
      { type: 'tower', near: at(100, 64), radius: 8 },
      { upgrade: 'mast' },
    ];
    return conquest(p, {
      home: at(91, 67),
      min: 16,
      stages: () => [
        { done: () => p.done('supply') || p.zone('sink').owner === 'player', path: [at(76, 68)], spot: at(58, 71) },
        ...(p.thorough ? [{ done: () => p.done('pantry'), min: 18, path: [at(98, 50), at(100, 34)], spot: at(106, 10) }] : []),
        { done: () => p.done('table'), min: 24, path: [at(60, 68), at(42, 62)], spot: at(23, 50) },
        { done: () => p.done('supply') || p.zone('fridge').owner === 'player', min: 22, path: [at(76, 46), at(74, 38)], spot: at(57, 16) },
        { done: () => p.done('conquer'), min: 26, path: [at(74, 38), at(56, 18), at(38, 22)], spot: at(17, 13) },
      ],
    });
  },

  // The Late Show: around the west wall to the dock, watch, then the two that are left.
  24: (p) => {
    let k = 0;
    const legs: { path: Vec2[]; done: () => boolean; spot: Vec2; rest?: number }[] = [
      ...(p.thorough ? [{ path: [at(28, 80), at(44, 74)], done: () => p.done('crew'), spot: at(47, 67) }] : []),
      { path: [at(8, 54), at(7, 36), at(6, 25)], done: () => p.done('wake'), spot: at(11, 18.4) },
      // Out of the way until the machine has been through.
      { path: [], done: () => p.state.hazards[0].phase === 'done', spot: at(6, 26) },
      { path: [at(24, 21), at(44, 18), at(62, 18), at(80, 21)], done: () => !station(at(98, 14)), spot: at(97, 15) },
      { path: [at(88, 30), at(94, 44), at(98, 54)], done: () => !station(at(101, 73)), spot: at(100, 71) },
      { path: [], done: () => p.done('stations'), spot: at(58, 41) },
      { path: [], done: () => false, spot: at(107, 44) },
    ];
    const station = (near: Vec2) => [...p.state.buildings.values()].some((b) => b.tag === 'station' && dist(b, near) < 6);
    return () => {
      p.runField();
      const c = centre(p.squad('main'));
      while (legs[k].done()) k++;
      const leg = legs[k];
      if (leg.spot.x === 107) return p.send('main', leg.spot, 'move', 1);
      const near = p.threat(c, 11);
      if (near && p.health('main') > 0.3) return p.send('main', near);
      if (leg.path.length && !p.march('main', leg.path, { key: `leg${k}`, rest: 0.7 })) return;
      const target = p.strongpoint(leg.spot, 9);
      if (p.done('crew') || !p.strandedInSight().length || !p.thorough) {
        if (target) return p.attack('main', target.id);
        return p.send('main', leg.spot, 'attackMove', 1.5);
      }
      p.send('main', p.strandedInSight()[0], 'move', 1);
    };
  },

  // One Toy Box: the box first, then the shelf, the track and the fort.
  25: (p) => {
    p.workerGoal = 14;
    p.scrapGoal = 2;
    p.armyGoal = 62;
    p.heroes = ['sprue', 'mold', 'dash'];
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2.4, medic: 0.8, thumper: 1.2, tank: 1.6, mortar: 0.8 };
    p.wishes = [
      { type: 'gunnest', near: at(30, 72), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'zapper', near: at(28, 76), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'barracks', count: 2 },
      { type: 'depot', near: at(37, 79), radius: 6 },
      { type: 'tower', near: at(18, 70), radius: 8 },
      { upgrade: 'mast' },
      { upgrade: 'gearworks' },
      { type: 'gunnest', near: at(22, 68), radius: 6 },
    ];
    const step = conquest(p, {
      home: at(27, 74),
      min: 14,
      stages: () => [
        { done: () => p.done('box'), path: [at(42, 62)], spot: at(60, 46) },
        { done: () => p.done('shelf'), min: 26, path: [at(38, 52), at(37, 34), at(37, 18)], spot: at(14, 15), sweep: true },
        { done: () => p.done('track'), min: 28, path: [at(50, 66), at(76, 70)], spot: at(101, 71) },
        ...(p.thorough ? [{ done: () => p.done('racer'), path: [], spot: at(104, 84) }] : []),
        { done: () => p.done('conquer'), min: 34, path: [at(60, 56), at(78, 38), at(80, 16)], spot: at(106, 13) },
      ],
    });
    return () => {
      if (!p.squad('sweep').length && p.own('sweeper').length) p.assign('sweep', p.own('sweeper'));
      step();
    };
  },

  // Half a Toy Box: the orders in turn, then the gap, then the Depot on the rise.
  31: (p) => {
    p.workerGoal = 6;
    p.armyGoal = 18;
    return () => {
      p.wishes = p.done('gather') ? [{ type: 'depot', near: at(17, 50), radius: 7 }, ...(p.done('depot') ? [{ type: 'barracks' as const }] : [])] : [];
      p.runBase();
      if (!p.done('look')) return p.send('main', at(34, 38));
      if (!p.done('raid') || p.army().length < 10) return p.guard('main', at(31, 39), at(26, 40), 17);
      if (!p.march('main', [at(48, 31), at(59, 22)], { rest: 0.5 })) return;
      const target = p.strongpoint(at(68, 11), 10);
      const near = p.threat(centre(p.squad('main')), 11);
      if (target && !near) p.attack('main', target.id);
      else p.send('main', near ?? at(66, 14));
    };
  },

  // The Clothesline: a gun at the door, a dozen rifles, then the far pole.
  32: (p) => {
    p.workerGoal = 9;
    p.mix = { trooper: 4, medic: 0.8 };
    p.wishes = [{ type: 'barracks' }, { type: 'gunnest', near: at(24, 47), radius: 6 }, { type: 'depot', near: at(33, 57), radius: 7 }, { type: 'barracks', count: 2 }];
    return conquest(p, {
      home: at(20, 47),
      min: 15,
      stages: () => [{ done: () => p.done('conquer'), path: [at(38, 53), at(54, 46), at(66, 33)], spot: at(80, 11) }],
    });
  },

  // Marble Run: Rattlers and a nest on every landing, the squad where it is loud.
  33: (p) => {
    p.workerGoal = 10;
    p.armyGoal = 44;
    p.patient = true;
    p.mix = { trooper: 3, gunner: 2, medic: 0.8, lobber: 1 };
    const landings = [
      { id: 'bottom', path: [at(42, 63), at(58, 62)], spot: at(71, 61), nest: at(76, 58) },
      { id: 'middle', path: [at(50, 60), at(38, 44)], spot: at(51, 38), nest: at(55, 34) },
      { id: 'top', path: [at(30, 30)], spot: at(33, 14), nest: at(39, 14) },
    ];
    return () => {
      const held = landings.filter((l) => p.zone(l.id).owner === 'player');
      p.wishes = [
        { upgrade: 'locker' },
        ...held.map((l) => ({ type: 'gunnest' as const, near: l.nest, radius: 5 })),
        { type: 'gunnest', near: at(24, 56), radius: 6 },
        { type: 'barracks', count: 2 },
        { type: 'depot', near: at(18, 43), radius: 7 },
      ];
      p.runBase();
      for (const l of held) {
        if (p.squad(l.id).length < 4 && p.squad('main').length > 9) p.detach('main', l.id, 1);
        p.guard(l.id, l.spot, l.spot, 11);
      }
      const home = at(17, 60);
      const loud = p.threat(home, 16) ?? held.map((l) => p.threat(l.spot, 12)).find((t) => t);
      const next = landings.find((l) => !held.includes(l));
      if (p.thorough && held.length === 3 && !p.done('biters')) {
        const nest = p.antBuildings().find((b) => b.type === 'burrow');
        const near = p.threat(at(52, 50), 9);
        if (near || !nest) return p.send('main', near ?? at(50, 46));
        return p.attack('main', nest.id);
      }
      if (loud) p.send('main', loud);
      else if (next && p.squad('main').length >= 10) p.march('main', next.path, { key: next.id }) && p.send('main', next.spot);
      else p.guard('main', next ? home : at(51, 40), home, 16);
    };
  },

  // The Porch Light: a lamp and a gun on every path, one squad in the middle.
  34: (p) => {
    p.workerGoal = 10;
    p.armyGoal = 42;
    p.mix = { trooper: 3, gunner: 2, medic: 0.8, lobber: 1, marksman: 0.8 };
    const middle = at(43, 39);
    p.wishes = [
      { type: 'lightpost', near: at(43, 27), radius: 5, workers: 1 },
      { type: 'lightpost', near: at(58, 39), radius: 5, workers: 1 },
      { type: 'lightpost', near: at(28, 40), radius: 5, workers: 1 },
      { type: 'gunnest', near: at(43, 31), radius: 5 },
      { type: 'gunnest', near: at(53, 39), radius: 5 },
      { type: 'gunnest', near: at(32, 41), radius: 5 },
      { type: 'gunnest', near: at(38, 52), radius: 5 },
      { type: 'lightpost', near: at(35, 56), radius: 5, workers: 1 },
      { type: 'barracks', count: 2 },
      { type: 'gunnest', near: at(43, 31), radius: 5, count: 2 },
    ];
    return () => {
      p.runBase();
      const threat = p.threat(at(43, 42), 21);
      if (p.thorough && !p.done('gramophone') && p.time < 300 && (p.squad('raid').length || (p.done('lights') && p.squad('main').length >= 18))) {
        if (!p.squad('raid').length) p.detach('main', 'raid', 11);
        if (p.march('raid', [at(60, 32), at(70, 18)])) {
          const near = p.threat(at(77, 12), 9);
          const box = p.antBuildings().find((b) => b.tag === 'gramophone');
          if (box && !near) p.attack('raid', box.id);
          else p.send('raid', near ?? at(75, 13));
        }
      } else if (p.squad('raid').length) p.assign('main', p.squad('raid'));
      p.send('main', threat ?? middle);
    };
  },

  // The Shoebox: north first, then the camp, then the hedge without looking back.
  35: (p) => {
    const legs = [
      { path: [at(14, 46), at(28, 34), at(33, 20)], done: () => strandedLeft(p, 'crew') <= 7, spot: at(33, 10) },
      { path: [at(36, 36), at(52, 34), at(62, 32), at(68, 27), at(78, 25)], done: () => p.done('crew'), spot: at(90, 14) },
      { path: [at(80, 26), at(60, 31), at(38, 39), at(16, 46)], done: () => false, spot: at(6, 57) },
    ];
    let k = 0;
    return () => {
      p.runField();
      const squad = p.squad('main');
      if (!squad.length) return;
      while (legs[k].done()) k++;
      const near = p.threat(centre(squad), 11);
      if (near) return p.send('main', near);
      if (!p.march('main', legs[k].path, { key: `leg${k}`, rest: 0.65, share: 0.6 })) return;
      const lost = p.strandedInSight()[0];
      if (lost && k < 2) return p.send('main', lost, 'move', 1);
      const flag = p.thorough && k === 1 && p.antBuildings().find((b) => b.tag === 'flag');
      if (flag) return p.attack('main', flag.id);
      p.send('main', legs[k].spot, k === 2 ? 'move' : 'attackMove', 2);
    };
  },

  // Driveway: hold the gap in the bricks, wind up three tanks, then the garage.
  36: (p) => {
    p.workerGoal = 12;
    p.scrapGoal = 1;
    p.armyGoal = 46;
    p.mix = { trooper: 3, rocketeer: 2.6, gunner: 1.4, medic: 0.8, tank: 2.4, sweeper: 0.5 };
    p.wishes = [
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'power', count: 2 },
      { type: 'gunnest', near: at(29, 60), radius: 6 },
      { type: 'depot', near: at(33, 63), radius: 6 },
      { type: 'barracks', count: 2 },
      { type: 'gunnest', near: at(27, 55), radius: 6 },
    ];
    return sweeping(p, conquest(p, {
      home: at(21, 61),
      min: 16,
      stages: () => [
        ...(p.thorough ? [{ done: () => p.done('unwound'), path: [at(44, 62)], spot: at(58, 67), lost: true }] : []),
        { done: () => razed(p, 'garage', at(98, 22)), min: 26, path: [at(50, 44), at(68, 40), at(88, 36)], spot: at(97, 21), sweep: true },
        { done: () => p.done('garage'), path: [], spot: at(83, 10) },
      ],
    }));
  },

  // Paddling Pool: something that flies, both pumps, and then across the dry floor.
  37: (p) => {
    p.workerGoal = 12;
    p.scrapGoal = 1;
    p.armyGoal = 50;
    p.mix = { trooper: 3, gunner: 1.6, rocketeer: 2, medic: 0.8, thumper: 0.8, tank: 1.4, helicopter: 1 };
    p.wishes = [
      { upgrade: 'gearworks' },
      { type: 'power', count: 2 },
      { type: 'gunnest', near: at(28, 68), radius: 6 },
      { type: 'gunnest', near: at(20, 54), radius: 6 },
      { type: 'depot', near: at(30, 77), radius: 6 },
      { type: 'barracks', count: 2 },
    ];
    const step = conquest(p, {
      home: at(20, 63),
      min: 18,
      stages: () => [
        { done: () => razed(p, 'pump', at(59, 6)), path: [at(20, 40), at(30, 20), at(42, 9)], spot: at(58, 7) },
        { done: () => p.done('pumps'), min: 20, path: [at(40, 76), at(70, 75), at(92, 62)], spot: at(104, 46) },
        { done: () => p.done('conquer'), min: 20, path: [at(92, 46)], spot: at(60, 41), after: () => p.state.waterLevel < -2.6 },
      ],
    });
    return () => {
      step();
      p.flyAlong('main');
    };
  },

  // Lights Out: around the rugs in plain steps, and the tanks at the far edge.
  38: (p) => {
    const rounds = [
      { who: at(38, 6), path: [at(9, 50), at(9, 40), at(16, 38), at(20, 26), at(24, 19), at(38, 17), at(38, 10)] },
      { who: at(99, 12), path: [at(43, 10), at(54, 8), at(66, 8), at(74, 14), at(84, 19), at(98, 17)] },
      { who: at(88, 57), path: [at(88, 24), at(75, 31), at(75, 40), at(75, 54), at(84, 57)] },
    ];
    let k = 0;
    return () => {
      p.runField();
      // The drivers wait for the walkers, and the other way round.
      const all = p.squad('main');
      if (!all.length) return;
      const awake = p.threat(centre(all), 8);
      if (awake) return p.send('main', awake);
      if (!p.done('tanks')) {
        if (p.march('main', rounds[k].path, { key: `r${k}`, mode: 'move', share: 0.8 })) {
          const lost = p.strandedInSight().find((u) => dist(u, rounds[k].who) < 5);
          if (lost) p.send('main', lost, 'move', 1);
          else k++;
        }
        return;
      }
      // Past the plans, between the shelf and the southern rug.
      if (!p.done('plans')) return void p.march('main', [at(75, 52), at(75, 37), at(58, 35)], { key: 'plans', mode: 'move', share: 0.5 });
      p.march('main', [at(47, 36), at(45, 52), at(34, 62), at(9, 62)], { key: 'home', mode: 'move', share: 0.5 });
    };
  },

  // Ant Road: both zones, the near side guarded, then across in the middle.
  39: (p) => {
    p.workerGoal = 13;
    p.scrapGoal = 1;
    p.armyGoal = 54;
    p.heroes = ['sprue', 'mold', 'dash'];
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2, medic: 0.8, sprayer: 1.2, thumper: 0.8, tank: 1.4 };
    p.wishes = [
      { type: 'gunnest', near: at(28, 64), radius: 6 },
      { type: 'power' },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'barracks', count: 2 },
      { type: 'zapper', near: at(27, 68), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'depot', near: at(31, 76), radius: 6 },
      { type: 'gunnest', near: at(24, 60), radius: 6 },
      { upgrade: 'mast' },
    ];
    return conquest(p, {
      home: at(24, 65),
      min: 14,
      stages: () => [
        { done: () => p.done('birdbath'), path: [at(27, 40)], spot: at(40, 22) },
        { done: () => p.done('sandpit'), min: 20, path: [at(42, 70)], spot: at(84, 65) },
        ...(p.thorough
          ? [
              { done: () => razed(p, 'road', at(60.5, 84.5)), min: 18, path: [at(70, 74)], spot: at(61, 82) },
              { done: () => razed(p, 'road', at(58.5, 3.5)), min: 22, path: [at(38, 24)], spot: at(59, 7) },
            ]
          : []),
        { done: () => p.done('conquer'), min: 28, path: [at(86, 62), at(99, 46), at(104, 34)], spot: at(109, 18) },
      ],
    });
  },

  // Sandcastle: a squad per gate, whoever has time helps; afterwards one tower at a time.
  40: (p) => {
    p.workerGoal = 12;
    p.armyGoal = 58;
    p.mix = { trooper: 3, rocketeer: 2, gunner: 2, medic: 0.8, thumper: 1, tank: 1 };
    const gates = [
      { id: 'north', post: at(50, 40), out: at(50, 31) },
      { id: 'west', post: at(37, 47), out: at(28, 46) },
      { id: 'east', post: at(63, 47), out: at(72, 46) },
    ];
    p.wishes = [
      { type: 'gunnest', near: at(53, 39), radius: 5 },
      { type: 'gunnest', near: at(36, 45), radius: 5 },
      { type: 'gunnest', near: at(64, 45), radius: 5 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'gunnest', near: at(50, 38), radius: 5, count: 2 },
      { type: 'tower', near: at(50, 45), radius: 6 },
      { type: 'barracks', count: 2 },
    ];
    const castle = at(50, 52);
    const towers = [at(50, 7), at(94, 39), at(6, 43)];
    return () => {
      p.recruitTo = [...gates].sort((a, b) => p.squad(a.id).length - p.squad(b.id).length)[0].id;
      if (p.done('hold')) p.recruitTo = 'main';
      if (p.time < 1.5) for (const u of p.army()) p.assign(u.y < 44 ? 'north' : u.x < 48 ? 'west' : u.x > 52 ? 'east' : 'north', [u]);
      p.runBase(1);
      if (!p.done('hold')) {
        const hot = gates.map((g) => p.threat(g.post, 13));
        const inside = p.threat(castle, 12);
        gates.forEach((g, i) => p.send(g.id, hot[i] ?? inside ?? hot.find((t) => t) ?? g.post));
        return;
      }
      if (p.squad('north').length) for (const g of gates) p.assign('main', p.squad(g.id));
      const side = towers.find((t) => p.antBuildings().some((b) => b.tag === 'siege' && dist(b, t) < 4) || p.fogAt(t) === 0);
      if (p.thorough && !p.done('beach')) {
        if (p.march('main', [at(72, 46), at(76, 66)], { key: 'beach' })) p.send('main', p.strandedInSight()[0] ?? at(88, 76), 'move', 1);
        return;
      }
      if (!side) return;
      const gate = gates[side.y < 20 ? 0 : side.x < 50 ? 1 : 2];
      if (!p.march('main', [gate.post, gate.out], { key: gate.id, rest: 0.5 })) return;
      const near = p.threat(centre(p.squad('main')), 11);
      const target = p.strongpoint(side, 9);
      if (target && !near) p.attack('main', target.id);
      else p.send('main', near ?? side);
    };
  },

  // Moving Day: everybody at the narrow place, and the trucks before the escort.
  41: (p) => {
    p.workerGoal = 13;
    p.armyGoal = 56;
    p.mix = { trooper: 3, rocketeer: 3, gunner: 1.6, medic: 0.8, tank: 1.4 };
    p.wishes = [
      { type: 'gunnest', near: at(60, 38), radius: 6 },
      { type: 'gunnest', near: at(64, 28), radius: 5 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'barracks', count: 2 },
      { type: 'gunnest', near: at(50, 56), radius: 6 },
      { type: 'gunnest', near: at(54, 36), radius: 6 },
      { type: 'power', count: 2 },
    ];
    const post = at(60, 36);
    return () => {
      p.runBase(1);
      if (p.squad('mines').length < p.own('sweeper').length) p.assign('mines', p.own('sweeper'));
      for (const [i, u] of p.squad('mines').entries()) {
        const spot = at(48 + i * 5, 30.8 + (i % 2));
        if (u.charges?.left && u.activity === 'idle' && p.every(4)) p.session.issue({ type: 'placeMine', units: [u.id], x: spot.x + ((p.time * 7) % 6), y: spot.y });
        else if (!u.charges?.left && u.activity === 'idle') p.session.issue({ type: 'move', units: [u.id], x: 58, y: 44 });
      }
      const cargo = p.ants().filter((u) => u.tag === 'cargo' || u.tag === 'staff').sort((a, b) => b.x - a.x)[0];
      const home = p.threat(at(56, 58), 13);
      const main = p.squad('main');
      if (cargo && dist(cargo, post) < 26) {
        const guns = main.filter((u) => u.type === 'rocketeer' || u.type === 'tank' || dist(u, cargo) < 9);
        if (guns.length && p.every(1)) p.session.issue({ type: 'attack', units: guns.map((u) => u.id), target: cargo.id });
        return;
      }
      p.send('main', home ?? p.threat(post, 18) ?? post);
    };
  },

  // The Other Half: the woodpile, the rhubarb, and the fort with everybody left.
  42: (p) => {
    p.workerGoal = 14;
    p.scrapGoal = 2;
    p.armyGoal = 64;
    p.heroes = ['sprue', 'mold', 'dash'];
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2.4, medic: 0.8, thumper: 1.2, tank: 1.6, mortar: 0.8 };
    p.wishes = [
      { type: 'gunnest', near: at(31, 72), radius: 6 },
      { type: 'workshop', radius: 14, workers: 3 },
      { type: 'gunnest', near: at(25, 63), radius: 6 },
      { type: 'power', count: 2 },
      { type: 'barracks', count: 2 },
      { type: 'depot', near: at(35, 74), radius: 6 },
      { upgrade: 'gearworks' },
      { upgrade: 'mast' },
      { type: 'zapper', near: at(28, 74), radius: 6 },
    ];
    return sweeping(p, conquest(p, {
      home: at(25, 71),
      min: 24,
      stages: () => [
        { done: () => p.done('woodpile'), path: [at(25, 46), at(25, 36)], spot: at(21, 12), sweep: true },
        { done: () => p.done('rhubarb'), min: 30, path: [at(50, 69), at(78, 72)], spot: at(106, 76) },
        { done: () => p.done('conquer'), min: 40, path: [at(104, 62), at(107, 48)], spot: at(108, 18) },
      ],
    }));
  },

  // Million Battle: spend it, then visit one neighbour after the other.
  201: (p) => {
    p.workerGoal = 16;
    p.dozerGoal = 4;
    p.armyGoal = 100;
    p.heroes = ['sprue', 'mold', 'dash'];
    p.mix = { trooper: 3, gunner: 2, rocketeer: 2.4, medic: 1, thumper: 1, tank: 3, halftrack: 1.6, mortar: 0.8 };
    const home = at(27, 80);
    p.wishes = [
      { type: 'barracks', near: at(24, 84), radius: 12, workers: 4 },
      { type: 'power', workers: 2 },
      { type: 'gunnest', near: at(21, 72), radius: 6, count: 2 },
      { type: 'gunnest', near: at(37, 87), radius: 6, count: 2 },
      { type: 'workshop', radius: 14, workers: 4 },
      { upgrade: 'locker' },
      { type: 'barracks', near: at(24, 84), radius: 16, count: 3, workers: 3 },
      { type: 'workshop', radius: 18, count: 3, workers: 3 },
      { type: 'bunker', near: at(33, 74), radius: 6 },
      { type: 'zapper', near: at(28, 74), radius: 7, count: 2 },
      { upgrade: 'gearworks' },
      { upgrade: 'annex' },
    ];
    return conquest(p, {
      home,
      min: 60,
      stages: () => [
        { done: () => p.done('tan'), path: [at(24, 60), at(20, 44)], spot: at(19, 19) },
        { done: () => p.done('blue'), path: [at(50, 90), at(76, 89)], spot: at(105, 89) },
        { done: () => p.done('red'), path: [at(62, 60), at(78, 40)], spot: at(105, 19) },
      ],
    });
  },
};

/** How many with this tag still wait to be picked up; the objective list says so. */
const strandedLeft = (p: AutoPlayer, tag: string): number => [...p.state.units.values()].filter((u) => u.tag === tag && u.activity === 'stranded').length;
/** True once the tagged building at this spot is gone. */
const razed = (p: AutoPlayer, tag: string, spot: Vec2): boolean => ![...p.state.buildings.values()].some((b) => b.tag === tag && dist(b, spot) < 5);

interface Stage {
  done: () => boolean;
  /** Regroup at each of these on the way. */
  path: Vec2[];
  spot: Vec2;
  /** Soldiers wanted before setting out. */
  min?: number;
  /** Lost soldiers wait here. */
  lost?: boolean;
  /** Sweepers go first over the last stretch. */
  sweep?: boolean;
  /** Waits at the end of the path until this is true. */
  after?: () => boolean;
}

/** Keeps the Sweepers in a squad of their own while the plan runs. */
function sweeping(p: AutoPlayer, step: () => void): () => void {
  return () => {
    if (p.squad('sweep').length < p.own('sweeper').length) p.assign('sweep', p.own('sweeper'));
    step();
  };
}

/** Hold the base, gather a proper force, then take one place after the other. */
function conquest(p: AutoPlayer, plan: { home: Vec2; min: number; stages: () => Stage[] }): () => void {
  const { home, stages } = { home: plan.home, stages: plan.stages() };
  let k = 0;
  let out = false;
  let since = 0;
  return () => {
    p.runBase(p.state.economy.power > 160 ? 0 : 1);
    const next = stages.findIndex((s) => !s.done());
    if (next < 0) return p.guard('main', home, home, 20);
    if (next !== k) (k = next), (out = p.squad('main').length >= (stages[k].min ?? plan.min) * 0.7);
    const stage = stages[k];
    const size = p.squad('main').length;
    if (!size) return void (out = false);
    const threat = p.threat(home, 20);
    if (out) since = p.time;
    else {
      // Nobody waits forever for the last few recruits.
      const wanted = (stage.min ?? plan.min) * Math.max(0.6, 1 - (p.time - since) / 300);
      if (size >= wanted && !threat) out = true;
      else return p.send('main', threat ?? home);
    }
    if (size < Math.max(6, (stage.min ?? plan.min) * 0.35)) {
      out = false;
      return p.send('main', home, 'move');
    }
    if (!p.march('main', stage.path, { key: `stage${k}`, rest: 0.6 })) return;
    if (stage.after && !stage.after()) return p.send('main', threat ?? stage.path.at(-1)!);
    if (stage.sweep && p.squad('sweep').length && !p.sweep('sweep', at((stage.path.at(-1)!.x + stage.spot.x) / 2, (stage.path.at(-1)!.y + stage.spot.y) / 2), 12)) {
      const c = centre(p.squad('main'));
      return p.send('main', p.threat(c, 9) ?? stage.path.at(-1)!);
    }
    const near = p.threat(centre(p.squad('main')), 10);
    if (near) return p.send('main', near);
    const lost = stage.lost && p.strandedInSight()[0];
    if (lost) return p.send('main', lost, 'move', 1);
    const target = p.strongpoint(stage.spot, 14);
    if (target && dist(centre(p.squad('main')), target) < 16) p.attack('main', target.id);
    else p.send('main', stage.spot);
  };
}
