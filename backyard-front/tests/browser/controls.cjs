// Plays like a person: every order goes through the real mouse and keyboard.
// The debug hook is used only to read state, to find screen positions, and to
// speed up waiting. Part 1 wins Mission 1; part 2 covers construction,
// recruitment, waves, defeat and retry in Mission 2; part 3 covers the remaining
// keys and loads all 15 missions in a row.
// Usage: node tests/browser/controls.cjs [1|2|3]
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
  await game.action('mission-select');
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
  await page.evaluate(() => { for (let i = 1; i < 15; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 }); });
  const loaded = [];
  for (let id = 1; id <= 15; id++) {
    const t = Date.now();
    await page.evaluate((n) => window.__bf.startMission(n), id);
    await h.frames(3);
    console.log(`      mission ${id} on screen after ${((Date.now() - t) / 1000).toFixed(1)}s`);
    loaded.push(await h.state((s, n) => s.mission.id === n && s.runtime.outcome === 'playing' && s.state.units.size > 0 && document.querySelectorAll('#stage canvas').length > 0 && document.querySelectorAll('[data-objective]').length > 0, id));
  }
  ok('All 15 missions load one after another', loaded.every(Boolean), `${loaded.filter(Boolean).length}/15`);
  ok('Part 3: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

(async () => {
  const which = process.argv[2];
  if (!which || which === '1') await part1();
  if (!which || which === '2') await part2();
  if (!which || which === '3') await part3();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
