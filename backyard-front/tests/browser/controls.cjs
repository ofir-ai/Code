// Plays like a person: every order goes through the real mouse and keyboard.
// The debug hook is used only to read state, to find screen positions, and to
// speed up waiting. Part 1 wins Mission 1; part 2 covers construction,
// recruitment, waves, defeat and retry in Mission 2; part 3 covers the remaining
// keys and loads all 25 ant missions in a row; part 4 uses the late-game kit in
// Mission 20: upgrades, support calls, Toy Dozer, Lookout Tower line, sticker
// pads, foam burst, helicopter, and light against a Spore Cap; part 5 goes
// indoors: snap-cap mines in Mission 22, the robot vacuum in Mission 24, and
// specialists and heroes from the queue in Mission 25; parts 6 and 7
// cover the campaign against the Tan army.
// Usage: node tests/browser/controls.cjs [1|2|3|4|5]
const { open, check } = require('./harness.cjs');

const results = [];
const ok = (name, pass, detail) => check(results, name, pass, detail);

async function helpers(game) {
  const { page } = game;
  const h = {
    page,
    state: (fn, arg) => page.evaluate(`(${fn})(window.__bf.session, ${JSON.stringify(arg ?? null)})`),
    frames: (n = 3) => page.evaluate((k) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n),
    speed: (s) => page.evaluate((v) => { window.__bf.speed = v; }, s),
    at: (x, y) => page.evaluate(([a, b]) => window.__bf.view.worldToScreen(a, b), [x, y]),
    look: async (x, y) => { await page.evaluate(([a, b]) => window.__bf.view.lookAt(a, b), [x, y]); await h.frames(4); },
    async click(x, y, button = 'left', modifiers) {
      const p = await h.at(x, y);
      await page.mouse.move(p.x, p.y, { steps: 3 });
      await h.frames(2);
      if (modifiers) await page.keyboard.down(modifiers);
      await page.mouse.click(p.x, p.y, { button });
      if (modifiers) await page.keyboard.up(modifiers);
      await h.frames(2);
    },
    async drag(x0, y0, x1, y1) {
      const a = await h.at(x0, y0), b = await h.at(x1, y1);
      await page.mouse.move(Math.min(a.x, b.x) - 25, Math.min(a.y, b.y) - 45);
      await page.mouse.down();
      await page.mouse.move(Math.max(a.x, b.x) + 25, Math.max(a.y, b.y) + 20, { steps: 6 });
      await h.frames(2);
      await page.mouse.up();
      await h.frames(2);
    },
    key: async (k) => { await page.keyboard.press(k); await h.frames(2); },
    async until(name, fn, seconds = 120, arg = null, speed = 6) {
      await h.speed(speed);
      const end = Date.now() + 90000;
      const limit = (await h.state((s) => s.state.time)) + seconds;
      let done = false;
      while (Date.now() < end) {
        done = await h.state(fn, arg);
        if (done || (await h.state((s) => (s ? s.state.time : 1e9))) > limit) break;
        await page.waitForTimeout(120);
      }
      await h.speed(1);
      ok(name, done);
      return done;
    },
    objective: (id) => page.getAttribute(`[data-objective="${id}"]`, 'data-status').catch(() => null),
    selected: () => page.evaluate(() => [...window.__bf.view.selectedIds]),
    res: async (k) => Number(await page.getAttribute(`[data-res="${k}"]`, 'data-value')),
    units: (type) => h.state((s, t) => [...s.state.units.values()].filter((u) => u.type === t && u.faction === 'player').map((u) => ({ id: u.id, x: u.x, y: u.y, activity: u.activity })), type),
    building: (type) => h.state((s, t) => { const b = [...s.state.buildings.values()].find((b) => b.type === t && b.faction === 'player'); return b ? { id: b.id, x: b.x, y: b.y, queue: b.queue.length, complete: b.complete, rally: b.rally } : null; }, type),
    freeSpot: (building, x, y) => h.state((s, a) => {
      let best = null;
      for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
        const tx = Math.round(a.x) + i, ty = Math.round(a.y) + j;
        const d = Math.hypot(i, j);
        if ((!best || d < best.d) && s.sim.checkPlacement(a.building, tx, ty).ok) best = { tx, ty, d };
      }
      return best;
    }, { building, x, y }),
  };
  return h;
}

async function part1() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false }));
  await game.screen('main-menu');
  await game.action('how-to-play'); await game.screen('how-to-play'); await game.action('back');
  await game.action('settings'); await game.screen('settings'); await game.action('back');
  await game.screen('main-menu');
  ok('Menus: How to play and Settings open and return', true);
  await game.action('mission-select'); await page.click('[data-campaign="ants"]'); await game.action('back');
  ok('The ant campaign can be chosen first', /The Ant War, mission 1: Sandbox Outpost/.test(await page.textContent('[data-action="new-campaign"]')));
  await game.action('new-campaign');
  await game.screen('briefing');
  await game.action('start-mission');
  await page.waitForSelector('[data-hud="minimap"]');
  await h.frames(6);

  // Camera
  const before = await h.at(20, 34);
  await page.keyboard.down('d'); await page.waitForTimeout(700); await page.keyboard.up('d'); await h.frames(3);
  const panned = await h.at(20, 34);
  ok('Camera pans with the keyboard', panned.x < before.x - 40, `${Math.round(before.x)} -> ${Math.round(panned.x)}`);
  await page.mouse.move(640, 300);
  const a0 = await h.at(20, 34), b0 = await h.at(24, 34);
  await page.mouse.wheel(0, 500); await h.frames(8);
  const a1 = await h.at(20, 34), b1 = await h.at(24, 34);
  ok('Camera zooms with the wheel', Math.abs(b1.x - a1.x) < Math.abs(b0.x - a0.x) * 0.95);
  await page.mouse.wheel(0, -500); await h.frames(8);

  // Selection
  await h.look(20, 34);
  let troops = await h.units('trooper');
  await h.click(troops[0].x, troops[0].y);
  ok('Left click selects one unit', (await h.selected()).length === 1);
  await h.drag(Math.min(...troops.map((u) => u.x)), Math.min(...troops.map((u) => u.y)), Math.max(...troops.map((u) => u.x)), Math.max(...troops.map((u) => u.y)));
  const picked = await h.selected();
  ok('Drag box selects the squad', troops.every((u) => picked.includes(u.id)), `${picked.length} selected`);
  await page.keyboard.press('Shift+Digit1'); await h.frames(2);

  // Movement
  await h.look(30, 28);
  await h.click(33, 24, 'right');
  await h.until('Right click moves the squad; lookout objective completes', (s) => s.runtime.objectives.find((o) => o.id === 'lookout').status === 'complete', 60);
  await h.frames(3);
  ok('Objective list shows it as complete', (await h.objective('lookout')) === 'complete');

  // Gathering
  await h.key('Escape');
  await h.look(20, 38);
  const haulers = await h.units('worker');
  await h.click(haulers[0].x, haulers[0].y);
  await h.click(haulers[1].x, haulers[1].y, 'left', 'Shift');
  ok('Shift click adds to the selection', (await h.selected()).length === 2);
  const node = await h.state((s) => { const n = [...s.state.nodes.values()].find((n) => n.type === 'toyTruck'); return { x: n.x, y: n.y }; });
  const stock = await h.res('plastic');
  await h.click(node.x, node.y, 'right');
  // Unit activity is assigned by the 20 Hz simulation. Two display frames can be shorter than one tick.
  await page.waitForFunction(t => window.__bf.session.state.tick > t, await h.state(s => s.state.tick));
  ok('Right click on a broken toy starts gathering', (await h.units('worker')).some((u) => u.activity === 'gathering' || u.activity === 'moving'));
  await h.until('Haulers deliver and keep going (at least 4 loads)', (s) => s.state.economy.plasticDelivered >= 40, 90);
  ok('HUD plastic total rises', (await h.res('plastic')) > stock, `${stock} -> ${await h.res('plastic')}`);

  // Training from the Command Post
  const hq = await h.building('hq');
  await h.click(hq.x, hq.y);
  await h.until('Enough plastic for a Hauler', (s) => s.state.economy.plastic >= 60, 60);
  await h.key('q');
  ok('Q trains a Hauler', (await h.building('hq')).queue === 1);
  await h.until('Gather objective completes', (s) => s.runtime.objectives.find((o) => o.id === 'gather').status === 'complete', 200);

  // Construction
  await h.until('Enough plastic for a Depot', (s) => s.state.economy.plastic >= 100, 200);
  await h.look(20, 38);
  await h.key('Escape');
  await h.key('Tab');
  if (!(await h.selected()).length) { const w = (await h.units('worker'))[0]; await h.click(w.x, w.y); }
  await h.key('b');
  ok('B opens the build menu', await page.isVisible('[data-cmd="build:depot"]'));
  await h.key('e');
  await h.click(hq.x, hq.y);
  const toast = await page.textContent('[data-hud="toast"]').catch(() => '');
  ok('Invalid placement is refused with a reason', !(await h.building('depot')) && /[a-z]{3}/i.test(toast), toast.trim());
  const spot = await h.freeSpot('depot', node.x - 1, node.y + 2);
  await h.click(spot.tx + 1.5, spot.ty + 1.5);
  ok('Left click places the Depot', !!(await h.building('depot')));
  await h.until('Depot gets built', (s) => s.runtime.objectives.find((o) => o.id === 'depot').status === 'complete', 90);

  // Pause
  // Esc cancels, then deselects, then pauses.
  for (let i = 0; i < 4 && !(await page.isVisible('[data-screen="pause"]')); i++) { await h.key('Escape'); await page.waitForTimeout(150); }
  await game.screen('pause');
  const t0 = await h.state((s) => s.state.time);
  await page.waitForTimeout(700);
  ok('Pause stops the clock', (await h.state((s) => s.state.time)) === t0);
  await game.action('resume'); await h.frames(3);

  // Fight
  await h.key('1');
  ok('Control group recall selects the squad', (await h.selected()).length >= 4);
  await h.look(32, 32);
  await h.key('f');
  await h.click(34, 31);
  ok('F + click gives an attack-move order', await h.state((s) => [...s.state.units.values()].some((u) => u.type === 'trooper' && u.orders[0]?.kind === 'attackMove')));
  await h.until('The ant raid is beaten and Mission 1 is won', (s) => s.runtime.outcome === 'victory', 400, null, 10);
  await h.speed(4);
  await game.screen('victory', 60000);
  await game.shot('controls-m1-victory');
  ok('Victory unlocks Mission 2', (await page.evaluate(() => window.__bf.progress.data.unlocked)) === 2);
  await page.reload();
  ok('Progress is kept after reopening', (await page.evaluate(() => window.__bf.progress.data.unlocked)) === 2);
  await game.action('continue');
  await game.screen('briefing');
  ok('Continue opens Mission 2', /Beneath the Flowerpot/.test(await page.textContent('[data-screen="briefing"]')));
  ok('Part 1: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

async function part2() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => {
    window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    window.__bf.progress.recordVictory(1, { time: 200, par: 300, unitsLost: 0 });
  });
  await page.reload();
  await game.action('mission-select'); await page.click('[data-campaign="ants"]');
  ok('Locked missions cannot be opened', (await page.getAttribute('[data-mission="3"]', 'data-state')) === 'locked');
  await page.click('[data-mission="2"]'); await game.screen('briefing'); await game.action('start-mission');
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);

  // Movement around obstacles: watch every step of a walk across the pots.
  const walk = await h.state((s) => {
    const t = s.terrain, u = [...s.state.units.values()].find((u) => u.type === 'trooper');
    let best = null;
    for (let y = 3; y < t.height - 3; y++) for (let x = 3; x < t.width - 3; x++) {
      if (t.blocked[y * t.width + x]) continue;
      let hit = 0;
      const d = Math.hypot(x - u.x, y - u.y);
      if (d < 12 || d > 20) continue;
      for (let k = 0; k < 40; k++) if (t.blocked[Math.floor(u.y + ((y + 0.5 - u.y) * k) / 40) * t.width + Math.floor(u.x + ((x + 0.5 - u.x) * k) / 40)]) hit++;
      if (!best || hit > best.hit) best = { x: x + 0.5, y: y + 0.5, hit, id: u.id, ux: u.x, uy: u.y };
    }
    return best;
  });
  await h.look(walk.ux, walk.uy);
  await h.click(walk.ux, walk.uy);
  await h.look(walk.x, walk.y);
  await page.evaluate((id) => {
    const s = window.__bf.session, tick = s.tick.bind(s);
    window.__inside = 0;
    s.tick = () => { const e = tick(); const u = s.state.units.get(id); if (u && s.terrain.blocked[Math.floor(u.y) * s.terrain.width + Math.floor(u.x)]) window.__inside++; return e; };
  }, walk.id);
  await h.click(walk.x, walk.y, 'right');
  await h.until('A Trooper walks around the flowerpots to the far side', (s, w) => { const u = s.state.units.get(w.id); return u && Math.hypot(u.x - w.x, u.y - w.y) < 1.5; }, 60, walk);
  ok('It never steps inside an obstacle', (await page.evaluate(() => window.__inside)) === 0, `straight line crosses ${walk.hit}/40 blocked samples`);

  // Minimap
  const box = await page.locator('[data-hud="minimap"]').boundingBox();
  const m0 = await h.at(20, 42);
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.3); await h.frames(8);
  const m1 = await h.at(20, 42);
  ok('Clicking the minimap moves the camera', Math.hypot(m1.x - m0.x, m1.y - m0.y) > 100);

  // Economy, barracks, recruitment, rally
  await h.look(20, 45);
  const haulers = await h.units('worker');
  await h.click(haulers[0].x, haulers[0].y); await h.click(haulers[1].x, haulers[1].y, 'left', 'Shift');
  const hq = await h.building('hq');
  await h.key('b');
  await page.click('[data-cmd="build:barracks"]'); await h.frames(2);
  const spot = await h.freeSpot('barracks', hq.x + 4, hq.y - 6);
  await h.look(spot.tx + 1.5, spot.ty + 1.5);
  await h.click(spot.tx + 1.5, spot.ty + 1.5);
  ok('Barracks placed from the build menu', !!(await h.building('barracks')));
  await h.until('Barracks completed', (s) => s.runtime.objectives.find((o) => o.id === 'barracks').status === 'complete', 90);
  const barracks = await h.building('barracks');
  await h.look(barracks.x, barracks.y);
  await h.click(barracks.x, barracks.y);
  ok('The selected Barracks offers Troopers', (await page.locator('[data-cmd="train:trooper"]').count()) === 1);
  await h.until('Haulers earn enough for a Trooper', (s) => s.state.economy.plastic >= 120, 150);
  await h.click(barracks.x, barracks.y);
  await page.click('[data-cmd="train:trooper"]'); await h.frames(2); await h.key('q');
  ok('Two Troopers are queued', (await h.building('barracks')).queue === 2);
  const cash = await h.res('plastic');
  await page.click('[data-queue-index="1"]'); await h.frames(3);
  ok('Cancelling a queued unit refunds it', (await h.building('barracks')).queue === 1 && (await h.res('plastic')) >= cash + 60, `${cash} -> ${await h.res('plastic')}`);
  await h.click(barracks.x + 4, barracks.y, 'right');
  ok('Right click sets a rally point', !!(await h.building('barracks')).rally);
  const count = (await h.units('trooper')).length;
  await h.until('A Trooper is recruited', (s, n) => [...s.state.units.values()].filter((u) => u.type === 'trooper').length > n, 40, count);
  await game.shot('controls-m2-base');

  // Waves, defeat and retry: dismiss the army and let the ants through.
  await h.until('A wave warning appears on the HUD', (s) => s.state.waves.length > 0 && !!document.querySelector('[data-hud="wave"]'), 200);
  await game.shot('controls-m2-wave');
  await h.key('Control+a'); await h.key('Delete');
  await page.evaluate(() => { const s = window.__bf.session; for (const b of s.state.buildings.values()) if (b.type === 'barracks') s.issue({ type: 'demolish', building: b.id }); s.issue({ type: 'move', units: [...s.state.units.values()].filter((u) => u.faction === 'player').map((u) => u.id), x: 5, y: s.terrain.height - 5 }); });
  await h.until('Without defenders the Command Post falls', (s) => s.runtime.outcome === 'defeat', 900, null, 30);
  await h.speed(4);
  await game.screen('defeat', 60000);
  await game.shot('controls-m2-defeat');
  ok('Defeat does not unlock Mission 3', (await page.evaluate(() => window.__bf.progress.data.unlocked)) === 2);
  await game.action('retry');
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(4);
  ok('Retry restarts the same mission from the beginning', await h.state((s) => s.mission.id === 2 && s.state.time < 10 && s.runtime.outcome === 'playing'));
  ok('Part 2: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

// Keys and situations the two mission runs above do not reach.
async function part3() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => {
    window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    for (let i = 1; i < 6; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
    window.__bf.startMission(2);
  });
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  await h.look(20, 45);
  const width = async () => (await h.at(24, 45)).x - (await h.at(20, 45)).x;
  await page.mouse.move(640, 300);
  let w0 = await width();
  await page.keyboard.press('PageDown'); await page.keyboard.press('PageDown'); await h.frames(10);
  let w1 = await width();
  ok('Page Down zooms', Math.abs(w1 - w0) > 2, `${w0.toFixed(0)} -> ${w1.toFixed(0)}`);
  await page.keyboard.press('PageUp'); await page.keyboard.press('PageUp'); await h.frames(10);
  w0 = await width();
  await page.keyboard.press('-'); await page.keyboard.press('-'); await h.frames(10);
  w1 = await width();
  ok('Minus zooms out', w1 < w0 - 2, `${w0.toFixed(0)} -> ${w1.toFixed(0)}`);
  await page.keyboard.press('+'); await page.keyboard.press('+'); await h.frames(10);

  // G: interrupt a loaded Hauler, then send it home.
  await h.look(20, 45);
  const [w] = await h.units('worker');
  const node = await h.state((s) => { const n = [...s.state.nodes.values()].find((n) => n.type === 'toyTruck'); return { x: n.x, y: n.y }; });
  await h.click(w.x, w.y);
  await h.click(node.x, node.y, 'right');
  await h.until('A Hauler picks up cargo', (s, id) => { const u = s.state.units.get(id); return u.carrying && u.carrying.amount >= 3; }, 40, w.id, 2);
  await h.key('x');
  await h.key('g');
  ok('G sends a loaded Hauler home', await h.state((s, id) => ['returning', 'moving', 'idle'].includes(s.state.units.get(id).activity) && s.state.units.get(id).orders[0]?.kind !== 'gather', w.id));
  await h.until('The cargo arrives', (s) => s.state.economy.plasticDelivered > 0, 40);

  // Delete twice dismantles; once does not.
  await page.evaluate(() => { const s = window.__bf.session; s.sim.script.spawnBuildings([{ building: 'depot', tx: 20, ty: 38 }]); });
  await h.look(21.5, 39.5);
  await h.key('Escape');
  await h.click(21.5, 39.5);
  await h.key('Delete');
  ok('One Delete only asks', !!(await h.building('depot')));
  await h.key('Delete');
  ok('Second Delete dismantles', !(await h.building('depot')));

  // Every mission starts, renders and can be left again.
  await page.evaluate(() => { for (let i = 1; i < 25; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 }); });

  // In a small window the longest description must not push the parts around under the pointer.
  await page.setViewportSize({ width: 960, height: 540 });
  await page.reload(); await game.screen('main-menu');
  await game.action('mission-select'); await game.screen('mission-select'); await page.click('[data-campaign="ants"]');
  const boards = new Set();
  let described = 0;
  for (let id = 1; id <= 25; id++) {
    const c = await page.evaluate((n) => { const r = document.querySelector(`[data-mission="${n}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
    await page.mouse.move(c.x, c.y);
    await h.frames(1);
    const seen = await page.evaluate(() => { const r = document.querySelector('.sprue').getBoundingClientRect(); return { board: `${r.x},${r.y},${r.width},${r.height}`, text: document.querySelector('.part-number').textContent }; });
    boards.add(seen.board);
    if (seen.text === `Mission ${id}`) described++;
  }
  ok('Mission select stays still while the pointer moves over it', boards.size === 1 && described === 25, `${described}/25 described, ${boards.size} layout`);
  await page.click('[data-mission="19"]');
  ok('A click on a part opens its briefing', !!(await game.screen('briefing').catch(() => null)));
  await page.setViewportSize({ width: 1280, height: 720 });

  const loaded = [];
  for (let id = 1; id <= 25; id++) {
    const t = Date.now();
    await page.evaluate((n) => window.__bf.startMission(n), id);
    await h.frames(3);
    console.log(`      mission ${id} on screen after ${((Date.now() - t) / 1000).toFixed(1)}s`);
    loaded.push(await h.state((s, n) => s.mission.id === n && s.runtime.outcome === 'playing' && s.state.units.size > 0 && document.querySelectorAll('#stage canvas').length > 0 && document.querySelectorAll('[data-objective]').length > 0, id));
  }
  ok('All 25 missions load one after another', loaded.length === 25 && loaded.every(Boolean), `${loaded.filter(Boolean).length}/25`);
  ok('Part 3: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

// The late-game kit, by mouse and hotkey. Only the units and the money are handed out.
async function part4() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => {
    window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    for (let i = 1; i < 20; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
    window.__bf.startMission(20);
  });
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  const hq = await h.building('hq');
  await h.state((s, p) => { s.sim.script.grant(6000, 3000); s.sim.script.reveal(p.x + 8, p.y - 6, 34, 9999); }, hq);
  const give = (building, x, y, upgrades = []) => h.state((s, a) => {
    let best = null;
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
      const tx = Math.round(a.x) + i, ty = Math.round(a.y) + j, d = Math.hypot(i, j);
      if ((!best || d < best.d) && s.sim.checkPlacement(a.building, tx, ty).ok) best = { tx, ty, d };
    }
    const [id] = s.sim.script.spawnBuildings([{ building: a.building, tx: best.tx, ty: best.ty, upgrades: a.upgrades }]);
    const b = s.state.buildings.get(id);
    return { id, x: b.x, y: b.y };
  }, { building, x, y, upgrades });
  const enlist = (unit, x, y) => h.state((s, a) => s.sim.script.spawnUnits([{ unit: a.unit, x: a.x, y: a.y }])[0], { unit, x, y });
  const where = (id) => h.state((s, i) => { const u = s.state.units.get(i) ?? s.state.buildings.get(i); return u ? { x: u.x, y: u.y } : null; }, id);
  const pick = async (id) => { const p = await where(id); await h.look(p.x, p.y + 2); await h.click(p.x, p.y); return (await h.selected()).includes(id); };
  const has = (cmd) => page.locator(`[data-cmd="${cmd}"]`).count().then((n) => n > 0);
  const upgraded = (id, up) => h.state((s, a) => s.state.buildings.get(a.id).upgrades.includes(a.up), { id, up });

  // Command Post upgrades, then a support call.
  await pick(hq.id);
  ok('The Command Post offers the Toolbox Annex, not yet the Signal Mast', (await has('upgrade:annex')) && !(await has('upgrade:mast')));
  await h.key('u');
  ok('U starts the upgrade in place', await h.state((s, id) => s.state.buildings.get(id).upgrading?.id === 'annex', hq.id));
  await h.until('The Toolbox Annex is fitted', (s, id) => s.state.buildings.get(id).upgrades.includes('annex'), 60, hq.id);
  await h.key('u');
  await h.until('The Signal Mast is fitted next', (s, id) => s.state.buildings.get(id).upgrades.includes('mast'), 80, hq.id);
  await pick(hq.id);
  const stock = await h.res('plastic');
  await h.key('t');
  await h.click(hq.x + 6, hq.y + 2);
  await h.until('T and a click call an Airmail Crate, and it pays out', (s, n) => s.state.economy.plastic > n, 40, stock, 3);
  await h.key('t');
  ok('A second call has to wait', !(await h.state((s) => s.sim.supportBlocker('airmail') === null)));

  // Two ways to refit a Zapper.
  const zapper = await give('zapper', hq.x + 7, hq.y - 7);
  await pick(zapper.id);
  ok('A Zapper offers a ground and an anti-air refit', (await has('upgrade:arcCoil')) && (await has('upgrade:skyZapper')));
  await h.key('y');
  await h.until('Y refits it as a Sky Zapper', (s, id) => s.state.buildings.get(id).upgrades.includes('skyZapper'), 60, zapper.id);
  await pick(zapper.id);
  ok('The other refit is gone for good', !(await has('upgrade:arcCoil')) && !(await upgraded(zapper.id, 'arcCoil')));

  // Workshop refit.
  const shop = await give('workshop', hq.x + 1, hq.y - 9);
  await pick(shop.id);
  ok('A plain Workshop builds the Windup Tank but refuses the helicopter', (await has('train:tank')) && (await page.getAttribute('[data-cmd="train:helicopter"]', 'aria-disabled')) === 'true');
  await h.key('u');
  await h.until('The Gearworks is fitted', (s, id) => s.state.buildings.get(id).upgrades.includes('gearworks'), 60, shop.id);
  await pick(shop.id);
  ok('Now the helicopter can be ordered', (await page.getAttribute('[data-cmd="train:helicopter"]', 'aria-disabled')) === 'false');

  // Toy Dozer: a tower tied into a barricade line, then a Dirt Mound.
  const free = await h.freeSpot('bunker', hq.x + 12, hq.y - 2);
  const dozer = await enlist('dozer', free.tx, free.ty + 4);
  await h.frames(2);
  ok('A Toy Dozer can be selected', await pick(dozer));
  await h.key('b');
  await page.click('[data-cmd="build:tower"]'); await h.frames(2);
  // Room for the tower and for four Barricades to its left.
  const spot = await h.state((s, a) => {
    let best = null;
    for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
      const tx = a.tx + i, ty = a.ty + j, d = Math.hypot(i, j);
      if (best && d >= best.d) continue;
      if (s.sim.checkPlacement('tower', tx, ty).ok && [1, 2, 3, 4].every((k) => s.sim.checkPlacement('barricade', tx - k, ty).ok)) best = { tx, ty, d };
    }
    return best;
  }, free);
  await h.look(spot.tx + 1, spot.ty + 2);
  await h.click(spot.tx + 1, spot.ty + 1);
  const tower = await h.building('tower');
  ok('The dozer places a Lookout Tower', !!tower);
  await h.until('It drives there and builds it', (s, id) => s.state.buildings.get(id)?.complete, 60, tower?.id);
  await pick(dozer);
  await h.key('b');
  await page.click('[data-cmd="build:barricade"]'); await h.frames(2);
  const row = await h.state((s, a) => { const out = []; for (let i = 0; i < 4; i++) { const tx = a.tx - 1 - i; if (!s.sim.checkPlacement('barricade', tx, a.ty).ok) break; out.push(tx); } return out; }, spot);
  const p0 = await h.at(spot.tx - 0.5, spot.ty + 0.5), p1 = await h.at(row.at(-1) + 0.5, spot.ty + 0.5);
  await page.mouse.move(p0.x, p0.y); await page.mouse.down(); await page.mouse.move(p1.x, p1.y, { steps: 6 }); await h.frames(3); await page.mouse.up(); await h.frames(3);
  const fence = await h.state((s) => [...s.state.buildings.values()].filter((b) => b.type === 'barricade').length);
  ok('Dragging lays a row of Barricades against the tower', fence === 4 && row.length === 4, `${fence} of ${row.length}`);
  await h.until('The line gets built', (s) => [...s.state.buildings.values()].filter((b) => b.type === 'barricade').every((b) => b.complete), 90);
  await game.shot('controls-m20-line');

  const mound = await h.state((s, a) => { const [id] = s.sim.script.spawnBuildings([{ building: 'mound', faction: 'ants', tx: a.tx, ty: a.ty }]); const b = s.state.buildings.get(id); return { id, x: b.x, y: b.y }; }, await h.freeSpot('bunker', spot.tx + 7, spot.ty + 2));
  await pick(dozer);
  await h.key('c');
  await h.look(mound.x, mound.y);
  await h.click(mound.x, mound.y);
  await h.until('C and a click clear a Dirt Mound', (s, id) => !s.state.buildings.has(id), 90, mound.id);

  // Special vehicles.
  const layer = await enlist('stickerLayer', free.tx + 1, free.ty + 7);
  await h.frames(2);
  await pick(layer);
  await h.key('t');
  const l = await where(layer);
  const clear = await h.freeSpot('bunker', l.x + 2, l.y);
  await h.click(clear.tx + 1.5, clear.ty + 1.5);
  await h.until('T and a click lay a sticker pad', (s) => s.state.pads.size > 0, 40);
  const bot = await enlist('popbot', free.tx + 5, free.ty + 8);
  await h.frames(2);
  await pick(bot);
  await h.key('r'); await h.frames(8);
  await h.until('R pops the bot, which is used up', (s, id) => !s.state.units.has(id), 10, bot, 1);
  const heli = await enlist('helicopter', hq.x, hq.y - 6);
  await h.frames(2);
  const sky = await where(heli);
  await h.look(sky.x, sky.y + 2);
  // It hangs well above the ground it is over, so aim for the machine itself.
  for (let up = 40; up <= 160 && !(await h.selected()).includes(heli); up += 15) {
    const p = await h.at(sky.x, sky.y);
    await page.mouse.click(p.x, p.y - up); await h.frames(2);
  }
  ok('Clicking the helicopter in the air selects it', (await h.selected()).includes(heli));
  const over = await h.state((s, p) => { const t = s.terrain; let best = null; for (let y = 4; y < t.height - 4; y++) for (let x = 4; x < t.width - 4; x++) { if (!t.blocked[y * t.width + x]) continue; const d = Math.hypot(x - p.x, y - p.y); if (d > 6 && d < 26 && (!best || d < best.d)) best = { x: x + 0.5, y: y + 0.5, d }; } return best; }, hq);
  await h.look(over.x, over.y + 2);
  await h.click(over.x, over.y, 'right');
  await h.until('The helicopter hovers right over an obstacle', (s, a) => { const u = s.state.units.get(a.id); return u && Math.hypot(u.x - a.x, u.y - a.y) < 1.5; }, 40, { id: heli, ...over });

  // Light opens a Spore Cap.
  const cap = await h.state((s) => { const b = [...s.state.buildings.values()].find((b) => b.type === 'sporecap'); return { id: b.id, x: b.x, y: b.y, shut: b.shut }; });
  ok('A Spore Cap stays closed in the dark', cap.shut);
  await h.state((s, c) => s.sim.script.reveal(c.x, c.y, 14, 9999), cap);
  await give('lightpost', cap.x + 3, cap.y + 2);
  await h.until('A Light Post beside it opens it', (s, id) => s.state.buildings.get(id).shut === false, 20, cap.id, 2);
  await h.look(cap.x, cap.y); await h.frames(12);
  await game.shot('controls-m20-cap');
  ok('Part 4: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

// Indoors: mines, the vacuum, specialists and heroes.
async function part5() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  const begin = async (id) => {
    await page.evaluate((n) => {
      window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
      for (let i = 1; i < 25; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
      window.__bf.startMission(n);
    }, id);
    await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  };
  const pick = async (id) => {
    const u = await h.state((s, i) => { const u = s.state.units.get(i); return { x: u.x, y: u.y }; }, id);
    // With nothing selected Esc would open the pause menu.
    if ((await h.selected()).length) await h.key('Escape');
    await h.look(u.x, u.y + 1);
    await h.click(u.x, u.y);
    return (await h.selected()).includes(id);
  };

  await begin(22);
  // They stand in a crowd, so take the first one the pointer really gets.
  let sweeper = null;
  for (const u of await h.units('sweeper')) if (sweeper === null && (await pick(u.id))) sweeper = u.id;
  ok('Clicking a Sweeper selects it', sweeper !== null);
  const mine = await h.state((s, id) => {
    const u = s.state.units.get(id);
    return [...s.state.mines.values()].filter((m) => m.faction === 'tan').map((m) => ({ id: m.id, x: m.x, y: m.y, d: Math.hypot(m.x - u.x, m.y - u.y) })).sort((a, b) => a.d - b.d)[0];
  }, sweeper);
  await h.key('v');
  await h.look(mine.x - 3, mine.y);
  await h.click(mine.x - 1.5, mine.y);
  await h.until('V and a click: the Sweeper finds the mine and takes it apart', (s, a) => !s.state.mines.has(a.mine) && s.state.units.has(a.unit), 60, { mine: mine.id, unit: sweeper });
  await game.shot('controls-m22-swept');
  await h.key('x');
  const spot = await h.state((s, id) => { const u = s.state.units.get(id); return { x: u.x - 3, y: u.y }; }, sweeper);
  await h.look(spot.x, spot.y);
  await h.key('z');
  await h.click(spot.x, spot.y);
  await h.until('Z and a click lay a mine of our own', (s) => [...s.state.mines.values()].some((m) => m.faction === 'player'), 30);

  await begin(24);
  const heroes = await h.state((s) => [...s.state.units.values()].filter((u) => u.faction === 'player' && u.activity !== 'stranded').map((u) => u.type).sort().join());
  ok('Mission 24 starts with the three heroes and a Patcher', heroes === 'dash,medic,mold,sprue', heroes);
  // Four tanks beside the dock keep this short.
  const zone = await h.state((s) => { const z = [...s.state.zones.values()].find((z) => z.id === 'dock'); return { x: z.x, y: z.y }; });
  const [guard] = await h.state((s, z) => s.sim.script.spawnUnits([{ unit: 'tank', x: z.x - 2, y: z.y + 7, count: 4 }]), zone);
  await h.frames(2);
  await pick(guard);
  await h.look(zone.x, zone.y + 3);
  await h.click(zone.x, zone.y + 1, 'right');
  await h.until('Standing on the button wakes the vacuum', (s) => s.state.hazards[0].phase !== 'idle', 90);
  await h.until('It sets off on its round', (s) => s.state.hazards[0].phase === 'running' && s.state.hazards[0].progress > 0.05, 60);
  const v = await h.state((s) => ({ x: s.state.hazards[0].x, y: s.state.hazards[0].y }));
  await h.look(v.x, v.y); await h.frames(4);
  await game.shot('controls-m24-vacuum');

  await begin(25);
  await h.state((s) => s.sim.script.grant(4000, 1500));
  const barracks = await h.building('barracks');
  await h.look(barracks.x, barracks.y);
  await h.click(barracks.x, barracks.y);
  const before = (await h.units('rocketeer')).length;
  await h.key('c');
  await h.until('C at the Barracks trains a Corker', (s, n) => [...s.state.units.values()].filter((u) => u.type === 'rocketeer' && u.faction === 'player').length > n, 60, before);
  await h.look(barracks.x, barracks.y);
  await game.shot('controls-m25-base');
  ok('Part 5: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

// The Tan Front: what a new player gets first, up to the first meeting with
// the other army. Part 7 loads all twelve missions in a row.
async function part6() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false }));
  await game.screen('main-menu');
  const label = await page.textContent('[data-action="new-campaign"]');
  ok('A new player starts against the Tan army', /The Tan Front, mission 1: Half a Toy Box/.test(label), label);
  await game.action('mission-select');
  const parts = () => page.locator('[data-mission]').count();
  const front = await parts();
  await page.click('[data-campaign="ants"]');
  ok('Mission select has a tab for either campaign', front === 12 && (await parts()) === 25, `${front} and ${await parts()} missions`);
  await page.click('[data-campaign="tan"]');
  await page.click('[data-mission="31"]'); await game.screen('briefing');
  ok('The briefing tells which campaign it is', /The Tan Front, mission 1 of 12/.test(await page.textContent('[data-screen="briefing"]')));
  await game.action('start-mission');
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  const sides = await h.state((s) => { const n = {}; for (const u of s.state.units.values()) n[u.faction] = (n[u.faction] ?? 0) + 1; return n; });
  ok('The enemy is an army of toy soldiers', sides.tan >= 4 && sides.player >= 6, JSON.stringify(sides));
  const life = () => page.evaluate(() => { const c = window.__bf.view.critters; return { wings: c.flyers.map((f) => [f.x, f.y]), bugs: c.crawlers.map((f) => [f.x, f.y]) }; });
  const l0 = await life();
  await h.frames(40);
  const l1 = await life();
  const moved = (a, b) => a.filter((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) > 0.02).length;
  ok('Butterflies and ladybirds live their own lives', moved(l0.wings, l1.wings) > 1 && moved(l0.bugs, l1.bugs) > 1, `${moved(l0.wings, l1.wings)} and ${moved(l0.bugs, l1.bugs)} on the move`);

  const troops = await h.units('trooper');
  await h.look(24, 35);
  const xs = troops.map((u) => u.x), ys = troops.map((u) => u.y);
  await h.drag(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
  ok('A box around the squad selects it', (await h.selected()).length === 6, `${(await h.selected()).length} selected`);
  await h.click(34, 38, 'right');
  await h.until('The squad takes a look over the gap', (s) => s.runtime.objectives.find((o) => o.id === 'look').status === 'complete', 60);
  await h.look(48, 32);
  await page.waitForTimeout(500);
  await game.shot('controls-m31-gap');
  await h.look(62, 22);
  await h.click(62, 19, 'right');
  await h.until('Tan and green soldiers shoot at each other', (s) => [...s.state.units.values()].some((u) => u.faction === 'tan' && u.hp < u.maxHp) && [...s.state.units.values()].some((u) => u.faction === 'player' && u.hp < u.maxHp), 90);
  ok('The ants stay out of it', await h.state((s) => [...s.state.units.values()].filter((u) => u.type.startsWith('ant')).every((u) => u.faction === 'neutral' && u.hp === u.maxHp)));
  await game.shot('controls-m31-fight');
  ok('Part 6: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

async function part7() {
  const game = await open();
  const { page } = game;
  const h = await helpers(game);
  await page.evaluate(() => window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false }));
  await game.screen('main-menu');
  await page.evaluate(() => { for (let i = 31; i < 42; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 }); });
  const loaded = [];
  for (let id = 31; id <= 42; id++) {
    await page.evaluate((n) => window.__bf.startMission(n), id);
    await h.frames(3);
    loaded.push(await h.state((s, n) => s.mission.id === n && s.runtime.outcome === 'playing' && [...s.state.units.values()].some((u) => u.faction === 'tan') && document.querySelectorAll('[data-objective]').length > 0, id));
  }
  ok('All 12 Tan missions load one after another, with Tan soldiers', loaded.length === 12 && loaded.every(Boolean), `${loaded.filter(Boolean).length}/12`);
  ok('Part 7: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

(async () => {
  const which = process.argv[2];
  if (!which || which === '1') await part1();
  if (!which || which === '2') await part2();
  if (!which || which === '3') await part3();
  if (!which || which === '4') await part4();
  if (!which || which === '5') await part5();
  if (!which || which === '6') await part6();
  if (!which || which === '7') await part7();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
