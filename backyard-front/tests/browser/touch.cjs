// The phone and tablet version, played with real touch input: no mouse, no
// keyboard. The debug hook only reads state, finds screen positions and speeds
// up waiting. Part 1 wins Mission 1 on a phone held sideways; part 2 builds,
// rallies, repairs and recruits in Mission 2 on a phone held upright; part 3
// measures the HUD in every state on nine screens; part 4 does the same for
// every menu; part 5 covers sound, turning the phone, the Back button, leaving
// the page, and a computer that has both a mouse and a touch screen.
// Usage: node tests/browser/touch.cjs [1|2|3|4|5] [n/of]
// Parts 3 and 4 take a while; with 1/3, 2/3 and 3/3 they run side by side.
const { open, hand, check } = require('./harness.cjs');

const results = [];
const ok = (name, pass, detail) => check(results, name, pass, detail);
const PHONE = { hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function helpers(game) {
  const { page } = game;
  const finger = await hand(page);
  const h = {
    page, finger,
    state: (fn, arg) => page.evaluate(`(${fn})(window.__bf.session, ${JSON.stringify(arg ?? null)})`),
    frames: (n = 3) => page.evaluate((k) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n),
    speed: (s) => page.evaluate((v) => { window.__bf.speed = v; }, s),
    at: (x, y) => page.evaluate(([a, b]) => window.__bf.view.worldToScreen(a, b), [x, y]),
    look: async (x, y) => { await page.evaluate(([a, b]) => window.__bf.view.lookAt(a, b), [x, y]); await h.frames(3); },
    tap: async (x, y) => { await finger.tap(await h.at(x, y)); await h.frames(3); },
    hold: async (x, y) => { await finger.hold(await h.at(x, y)); await h.frames(3); },
    press: async (selector) => { await finger.on(selector); await h.frames(3); },
    // A button of the HUD; what a phone keeps back is behind More, and Army and Box appear once nothing is selected.
    tool: async (id) => {
      const b = `[data-tool="${id}"]`;
      if (/army|box/.test(id) && !(await page.isVisible(b))) await h.press('[data-tool="drop"]');
      if (!(await page.isVisible(b))) await h.press('[data-tool="more"]');
      await h.press(b);
    },
    selected: () => page.evaluate(() => [...window.__bf.view.selectedIds]),
    mode: () => page.evaluate(() => window.__bf.view.actions.mode),
    camera: () => page.evaluate(() => { const r = window.__bf.view.rig; return { x: r.x, y: r.y, span: r.span }; }),
    ghost: () => page.evaluate(() => { const { x, y } = window.__bf.view.touch.ghost; return { x, y }; }),
    tip: () => page.textContent('.h-tip p').catch(() => ''),
    units: (type) => h.state((s, t) => [...s.state.units.values()].filter((u) => u.type === t && u.faction === 'player').map((u) => ({ id: u.id, x: u.x, y: u.y, activity: u.activity, order: u.orders[0]?.kind })), type),
    building: (type) => h.state((s, t) => { const b = [...s.state.buildings.values()].find((b) => b.type === t && b.faction === 'player'); return b ? { id: b.id, x: b.x, y: b.y, hp: b.hp, queue: b.queue.length, complete: b.complete, rally: b.rally } : null; }, type),
    freeSpot: (building, x, y) => h.state((s, a) => {
      let best = null;
      for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
        const tx = Math.round(a.x) + i, ty = Math.round(a.y) + j, d = Math.hypot(i, j);
        if ((!best || d < best.d) && s.sim.checkPlacement(a.building, tx, ty).ok) best = { tx, ty, d };
      }
      return best;
    }, { building, x, y }),
    async box(units) {
      const p = await Promise.all(units.map((u) => h.at(u.x, u.y)));
      const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
      return [{ x: Math.min(...xs) - 28, y: Math.min(...ys) - 40 }, { x: Math.max(...xs) + 28, y: Math.max(...ys) + 14 }];
    },
    async until(name, fn, seconds = 120, speed = 8, arg = null) {
      await h.speed(speed);
      const end = Date.now() + 80000;
      const limit = (await h.state((s) => s.state.time)) + seconds;
      let done = false;
      while (Date.now() < end) {
        done = await h.state(fn, arg);
        if (done || (await h.state((s) => (s ? s.state.time : 1e9))) > limit) break;
        await page.waitForTimeout(100);
      }
      await h.speed(1);
      ok(name, done);
      return done;
    },
  };
  return h;
}

const done = (id) => `(s) => s.runtime.objectives.find((o) => o.id === '${id}').status === 'complete'`;

async function part1() {
  const game = await open({ width: 844, height: 390, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  const { finger } = h;
  await game.screen('main-menu');
  ok('A phone starts with fast graphics', (await page.evaluate(() => window.__bf.progress.data.settings.quality)) === 'low');
  await h.press('[data-action="how-to-play"]'); await game.screen('how-to-play');
  await h.press('[data-tab="controls"]');
  const help = await page.textContent('.howto-body');
  ok('How to play explains gestures, not keys', /Pinch/.test(help) && !/WASD|Right Click|Shift/.test(help));
  await h.press('[data-action="back"]'); await game.screen('main-menu');
  await h.press('[data-action="mission-select"]'); await h.press('[data-campaign="ants"]'); await h.press('[data-action="back"]');
  await h.press('[data-action="new-campaign"]'); await game.screen('briefing');
  ok('The briefing gives its advice for fingers', !/click/i.test(await page.textContent('.advice')));
  await h.press('[data-action="start-mission"]');
  await page.waitForSelector('[data-hud="minimap"]');
  await h.frames(6);

  // Looking around, as the first two tips ask.
  ok('The first tip speaks of a finger', /finger/.test(await h.tip()), await h.tip());
  const c0 = await h.camera();
  await finger.drag([{ x: 480, y: 190 }, { x: 380, y: 160 }]); await h.frames(3);
  const c1 = await h.camera();
  ok('One finger moves the view', c1.x > c0.x + 1.5 && c1.y > c0.y + 0.4, `${c0.x.toFixed(1)} -> ${c1.x.toFixed(1)}`);
  await finger.drag([[{ x: 380, y: 170 }, { x: 330, y: 170 }], [{ x: 440, y: 170 }, { x: 490, y: 170 }]]); await h.frames(3);
  const c2 = await h.camera();
  ok('Two fingers apart zoom in', c2.span < c1.span * 0.75, `${c1.span.toFixed(1)} -> ${c2.span.toFixed(1)} tiles`);
  await finger.drag([[{ x: 250, y: 170 }, { x: 350, y: 170 }], [{ x: 570, y: 170 }, { x: 470, y: 170 }]]); await h.frames(3);
  ok('Two fingers together zoom out', (await h.camera()).span > c2.span * 1.5);
  ok('The game takes note of both', /Troopers/.test(await h.tip()), await h.tip());

  // Selecting
  await h.look(21, 31);
  let troops = await h.units('trooper');
  await h.tap(troops[0].x, troops[0].y);
  ok('A tap selects one soldier', (await h.selected()).length === 1);
  const p0 = await h.at(troops[0].x, troops[0].y);
  await finger.doubleTap(p0); await h.frames(2);
  ok('A double tap selects all of them', (await h.selected()).length === 6);
  await h.tool('drop');
  ok('Deselect lets go of them', (await h.selected()).length === 0);
  await finger.drag(await h.box(troops), { rest: 650 }); await h.frames(3);
  ok('Resting a finger and dragging draws a box', (await h.selected()).length === 6, `${(await h.selected()).length} selected`);
  await h.tool('group');
  await h.tool('drop');
  await h.press('.h-groups [data-group="1"]');
  ok('Group 1 brings them back', (await h.selected()).length === 6);

  // Moving
  await h.look(29, 28);
  await h.tap(33, 24);
  await h.until('A tap on the ground sends them; the lookout is reached', done('lookout'), 60);

  // Gathering
  await h.look(19, 38);
  const haulers = await h.units('worker');
  await h.tool('box');
  await finger.drag(await h.box(haulers)); await h.frames(3);
  ok('The Box button draws one without the wait', (await h.selected()).length === 2);
  const node = await h.state((s) => { const n = [...s.state.nodes.values()].find((n) => n.type === 'toyTruck'); return { x: n.x, y: n.y }; });
  await h.tap(node.x, node.y);
  await page.waitForFunction((t) => window.__bf.session.state.tick > t, await h.state((s) => s.state.tick));
  ok('A tap on the broken toy starts gathering', (await h.units('worker')).every((u) => u.order === 'gather'));

  // Training
  const hq = await h.building('hq');
  await h.look(hq.x + 4, hq.y + 2);
  await h.tool('drop');
  await h.tap(hq.x, hq.y);
  ok('A tap selects the Command Post', (await h.selected())[0] === hq.id);
  await h.until('Enough plastic for a Hauler', (s) => s.state.economy.plastic >= 60, 60);
  await h.press('[data-cmd="train:worker"]');
  ok('Its button trains a Hauler', (await h.building('hq')).queue === 1);
  await h.press('.h-slot[data-queue-index="0"]');
  ok('A tap on the queue cancels it', (await h.building('hq')).queue === 0);
  await h.press('[data-cmd="train:worker"]');
  await h.until('120 plastic delivered', done('gather'), 200);

  // Construction
  await h.until('Enough plastic for a Depot', (s) => s.state.economy.plastic >= 100, 200);
  await h.press('.h-idle');
  if (!(await h.selected()).length || (await h.selected())[0] === hq.id) { await h.tool('drop'); const w = (await h.units('worker')).find((u) => Math.hypot(u.x - hq.x, u.y - hq.y) > 3); await h.look(w.x, w.y); const v = (await h.units('worker')).find((u) => u.id === w.id); await h.tap(v.x, v.y); }
  await h.press('[data-cmd="build"]');
  await h.press('[data-cmd="build:depot"]');
  ok('The structure waits to be placed', (await h.mode()).kind === 'place' && (await page.isVisible('[data-aim="place"]')));
  const spot = await h.freeSpot('depot', node.x - 1, node.y + 2);
  await h.look(hq.x + 2, hq.y + 1);
  await h.tap(hq.x, hq.y);
  await h.press('[data-aim="place"]');
  ok('A bad spot is refused with a reason', !(await h.building('depot')) && (await page.getAttribute('.h-aim', 'class')).includes('bad') && (await page.textContent('.h-aim p')).length > 8, await page.textContent('.h-aim p'));
  await h.look(spot.tx + 1.5, spot.ty + 1.5);
  await finger.tap({ x: 420, y: 150 }); await h.frames(3);
  const g = await h.ghost();
  const from = await h.at(g.x, g.y), to = await h.at(spot.tx + 1.5, spot.ty + 1.5);
  await finger.drag([{ x: from.x + 6, y: from.y + 4 }, { x: to.x + 6, y: to.y + 4 }]); await h.frames(3);
  const c3 = await h.ghost();
  ok('A finger drags it into place', Math.hypot(c3.x - spot.tx - 1.5, c3.y - spot.ty - 1.5) < 0.4, `${c3.x.toFixed(1)}, ${c3.y.toFixed(1)}`);
  await game.shot('touch-place');
  await h.press('[data-aim="place"]');
  ok('Place builds it', !!(await h.building('depot')));
  await h.until('The Depot is finished', done('depot'), 90);

  // Pause and fight
  await h.press('[data-hud="menu"], .hud-top .time button');
  await game.screen('pause');
  const t0 = await h.state((s) => s.state.time);
  await page.waitForTimeout(500);
  ok('The menu button pauses', (await h.state((s) => s.state.time)) === t0);
  await h.press('[data-action="resume"]');
  await h.tool('army');
  ok('Army selects every soldier', (await h.selected()).length >= 6);
  await h.look(32, 32);
  await h.press('[data-cmd="attackMove"]');
  ok('Attack-move says what to do next', /Tap where to advance/.test(await page.textContent('.h-aim')));
  await h.tap(34, 31);
  ok('A tap gives the order', (await h.units('trooper')).some((u) => u.order === 'attackMove') && (await h.mode()).kind === 'normal');
  await h.until('The raid is beaten and Mission 1 is won, with fingers only', (s) => s.runtime.outcome === 'victory', 400, 10);
  await h.speed(4);
  await game.screen('victory', 60000);
  await game.shot('touch-m1-victory');
  await h.press('[data-action="next-mission"]');
  await game.screen('briefing');
  ok('The next mission opens', /Beneath the Flowerpot/.test(await page.textContent('[data-screen="briefing"]')));
  ok('Part 1: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

async function part2() {
  const game = await open({ width: 390, height: 844, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  const { finger } = h;
  await game.screen('main-menu');
  await page.evaluate(() => {
    for (let i = 1; i < 6; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
    window.__bf.startMission(5);
  });
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(8);
  const hq = await h.building('hq');
  const seen = await h.at(hq.x, hq.y);
  const free = await page.evaluate(() => window.__bf.view.hud.clear());
  ok('Upright: the base is in the open part of the screen at the start', seen.y > free.y0 && seen.y < free.y1 && seen.x > 0 && seen.x < 390, `${Math.round(seen.x)}, ${Math.round(seen.y)}, open down to ${Math.round(free.y1)}`);

  // Minimap
  const map = await page.locator('[data-hud="minimap"]').boundingBox();
  const c0 = await h.camera();
  await finger.tap({ x: map.x + map.width * 0.75, y: map.y + map.height * 0.3 }); await h.frames(25);
  const c1 = await h.camera();
  ok('A tap on the minimap moves the view', Math.hypot(c1.x - c0.x, c1.y - c0.y) > 5);
  await h.tool('army');
  await finger.hold({ x: map.x + map.width * 0.5, y: map.y + map.height * 0.45 }, 800); await h.frames(3);
  ok('A finger resting on the minimap sends the army', await h.state((s) => [...s.state.units.values()].filter((u) => u.faction === 'player' && u.orders[0]?.kind === 'move').length >= 3));
  await h.press('[data-cmd="stop"]');

  // A rally point
  await h.look(hq.x + 2, hq.y + 1);
  await h.tool('drop');
  await h.tap(hq.x, hq.y);
  await h.tool('rally');
  const f = await h.freeSpot('depot', hq.x + 4, hq.y + 2);
  await h.look(hq.x + 2, hq.y + 1);
  await h.tap(f.tx + 1, f.ty + 1);
  const rally = (await h.building('hq')).rally;
  ok('Rally, then a tap, sets the rally point', !!rally && Math.hypot(rally.x - f.tx - 1, rally.y - f.ty - 1) < 1, JSON.stringify(rally));

  // What a button does
  const b = await page.locator('[data-cmd="train:worker"]').boundingBox();
  await finger.down({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  await page.waitForSelector('.h-tooltip', { state: 'visible', timeout: 5000 }).catch(() => {});
  await h.frames(2);
  const told = await page.textContent('.h-tooltip');
  await game.shot('touch-tooltip');
  await finger.up(); await h.frames(3);
  ok('Resting on a button explains it and does not press it', /Hauler/.test(told) && (await h.building('hq')).queue === 0, told.trim().slice(0, 40));
  ok('The explanation goes away with the finger', !(await page.isVisible('.h-tooltip')));

  // Repair
  await h.state((s) => { [...s.state.buildings.values()].find((b) => b.type === 'hq').hp -= 400; });
  await h.tool('drop');
  const w = (await h.units('worker'))[0];
  await h.look(w.x, w.y);
  const w2 = (await h.units('worker')).find((u) => u.id === w.id);
  await h.tap(w2.x, w2.y);
  ok('A tap selects a Hauler', (await h.selected()).length === 1);
  await h.look(hq.x + 2, hq.y + 1);
  await h.hold(hq.x, hq.y);
  ok('Resting on the damaged Command Post orders a repair', (await h.units('worker')).some((u) => u.order === 'repair'));

  // A line of barricades
  await h.press('[data-cmd="build"]');
  await h.press('[data-cmd="build:barricade"]');
  const n0 = await h.state((s) => [...s.state.buildings.values()].filter((b) => b.type === 'barricade').length);
  const line = await h.state((s, a) => {
    for (let r = 2; r < 12; r++) for (const j of [r, -r]) for (let i = -4; i < 3; i++) if ([0, 1, 2].every((k) => s.sim.checkPlacement('barricade', Math.round(a.x) + i + k, Math.round(a.y) + j).ok)) return { x: Math.round(a.x) + i, y: Math.round(a.y) + j };
    return null;
  }, hq);
  await h.look(line.x + 1, line.y);
  await h.tap(line.x + 0.5, line.y + 0.5);
  const a = await h.at(line.x + 0.5, line.y + 0.5), z = await h.at(line.x + 2.5, line.y + 0.5);
  await finger.drag([a, z]); await h.frames(3);
  ok('Dragging a barricade makes a line', /3 sections/.test(await page.textContent('.h-aim p')), await page.textContent('.h-aim p'));
  await h.press('[data-aim="place"]');
  const n1 = await h.state((s) => [...s.state.buildings.values()].filter((b) => b.type === 'barricade').map((b) => `${b.x},${b.y},${b.faction},${b.complete}`));
  ok('Place puts up all of it', n1.length === n0 + 3, `${n0} -> ${n1.join(' ')}`);
  await h.press('[data-aim="cancel"]').catch(() => {});

  // Orders in a row
  await h.tool('army');
  await h.tool('add');
  await h.look(hq.x + 2, hq.y + 1);
  await h.tap(f.tx + 1, f.ty + 1); await h.tap(f.tx + 1, f.ty + 3);
  ok('With Add switched on, orders line up', await h.state((s) => [...s.state.units.values()].some((u) => u.faction === 'player' && u.orders.length >= 2)));
  await h.tool('add');
  ok('Part 2: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

const SCREENS = [[844, 390], [667, 375], [932, 430], [640, 360], [390, 844], [360, 640], [430, 932], [1180, 820], [820, 1180]].filter((_, i) => { const [n, of] = (process.argv[3] || '1/1').split('/').map(Number); return i % of === n - 1; });

/** Everything on the HUD: on screen, large enough, legible, and not on top of each other. */
const auditHud = () => {
  const out = [];
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; };
  const name = (e) => e.dataset.cmd || e.dataset.tool || e.dataset.aim || (typeof e.className === 'string' && e.className) || e.tagName;
  const inside = (r) => r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
  for (const e of document.querySelectorAll('.hud button, .hud [data-hud="minimap"]')) {
    if (!seen(e) || e.closest('.h-kinds') || e.matches('.h-goal')) continue;
    const r = e.getBoundingClientRect();
    if (!inside(r)) out.push(`outside: ${name(e)}`);
    if (Math.min(r.width, r.height) < (e.matches('.h-slot') ? 29 : 36)) out.push(`small: ${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const e of document.querySelectorAll('.h-name, .h-tools span, .h-aim h2, .pick-main h2')) if (seen(e) && e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).display !== 'inline') out.push(`cut off: ${e.textContent}`);
  for (const e of document.querySelectorAll('.h-grid button')) { const n = e.querySelector('.h-name'); if (n && seen(n) && n.getBoundingClientRect().width > e.getBoundingClientRect().width + 1) out.push(`too long: ${n.textContent}`); }
  const blocks = [...document.querySelectorAll('.hud-top .h-part, .h-orders, .h-tip, .h-msg, .h-mapbox, .h-tools button, .h-pick, .h-card, .h-grid button, .h-moar, .h-aim, .h-wave, .h-alert')].filter(seen);
  blocks.forEach((a, i) => blocks.slice(i + 1).forEach((b) => {
    const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    if (!a.contains(b) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) out.push(`overlap: ${name(a)} / ${name(b)}`);
  }));
  // What the player sees of the battlefield, whether or not a panel lets taps through.
  const boxes = [...blocks, ...[...document.querySelectorAll('.hud button, .h-drawer')].filter((e) => seen(e) && !e.matches('.h-pointer'))].map((e) => e.getBoundingClientRect());
  let open = 0;
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const px = ((x + 0.5) / 40) * innerWidth, py = ((y + 0.5) / 40) * innerHeight;
    if (!boxes.some((b) => px >= b.left && px <= b.right && py >= b.top && py <= b.bottom)) open++;
  }
  return { out: [...new Set(out)], open: open / 1600 };
};

async function part3() {
  const game = await open({ width: 844, height: 390, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  await game.screen('main-menu');
  await page.evaluate(() => {
    for (let i = 1; i < 20; i++) window.__bf.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
    window.__bf.progress.updateSettings({ fullscreen: false }); // the test changes the size of the window
    window.__bf.startMission(20);
  });
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(5);
  // A purse that affords everything, in the longest numbers there are, and one of each.
  await h.state((s) => { s.state.economy.plastic = 1e6; s.state.economy.power = 1e6; });
  const act = (code) => page.evaluate(`(() => { const v = window.__bf.view, a = v.actions, s = window.__bf.session.state; const own = (k) => [...s[k].values()].filter((e) => e.faction === 'player'); ${code} })()`);
  const states = [
    ['nothing', `a.cancelMode(); a.select([]);`],
    ['army', `a.selectAllCombat();`],
    ['more orders', `document.querySelector('[data-tool="more"]')?.click();`],
    ['hauler', `a.select([own('units').find((u) => u.type === 'worker').id]);`],
    ['build menu', `a.page = 'build';`],
    ['placing', `a.mode = { kind: 'place', building: 'workshop', anchor: null };`],
    ['aiming', `a.select(own('units').filter((u) => u.type === 'trooper').map((u) => u.id)); a.arm('attackMove');`],
    ['Command Post', `a.cancelMode(); const q = own('buildings').find((b) => b.type === 'hq'); a.select([q.id]); if (!q.queue.length) for (let i = 0; i < 5; i++) window.__bf.session.issue({ type: 'train', building: q.id, unit: 'worker' });`],
  ];
  for (const [w, height] of SCREENS) {
    await page.setViewportSize({ width: w, height });
    const bad = [];
    let least = 1;
    for (const [name, code] of states) {
      await act(code); await h.frames(7);
      const r = await page.evaluate(auditHud);
      least = Math.min(least, r.open);
      if (process.env.BF_SHARES) console.log(`share ${w}x${height} ${name}: ${Math.round(r.open * 100)}%`);
      bad.push(...r.out.map((o) => `${name}: ${o}`));
      if (name === 'build menu' || name === 'Command Post' || r.out.length) await game.shot(`touch-hud-${w}x${height}-${name.replace(' ', '-')}`);
    }
    ok(`HUD at ${w}x${height}: all in reach, nothing overlaps`, !bad.length, bad.slice(0, 5).join('; ') || `at least ${Math.round(least * 100)}% open ground`);
    ok(`HUD at ${w}x${height}: the battlefield keeps its share`, least >= (Math.min(w, height) < 500 ? 0.7 : 0.5), `${Math.round(least * 100)}%`);
  }
  ok('Part 3: no page errors', !game.problems.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

const auditMenu = () => {
  const s = document.querySelector('.sheet');
  const out = [];
  if (s.scrollWidth > s.clientWidth + 1) out.push('scrolls sideways');
  const box = s.getBoundingClientRect();
  if (box.top < -1 || box.bottom > innerHeight + 1) out.push('sheet leaves the screen');
  for (const e of s.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    const name = (e.className.baseVal ?? e.className) || e.tagName;
    if (r.right > innerWidth + 1 || r.left < -1) out.push(`too wide: ${name}`);
    if (e.matches('button, input') && Math.min(r.width, r.height) < 40) out.push(`small: ${name} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (e.matches('.btn-label, .part-title, h2, h3') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth) out.push(`cut off: ${e.textContent.slice(0, 20)}`);
  }
  // The way on is always in view.
  const a = s.querySelector('.actions')?.getBoundingClientRect();
  if (a && (a.bottom > innerHeight + 1 || a.height > innerHeight * 0.45)) out.push(`buttons ${Math.round(a.top)} to ${Math.round(a.bottom)}`);
  return [...new Set(out)];
};

async function part4() {
  const game = await open({ width: 844, height: 390, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  await game.screen('main-menu');
  await page.evaluate(() => {
    const b = window.__bf;
    for (let i = 1; i <= 42; i++) if (b.progress.isUnlocked(i)) b.progress.recordVictory(i, { time: 200, par: 300, unitsLost: 0 });
    const objectives = [{ id: 'a', text: 'Hold the crossing until the column is through', status: 'active', optional: false, markers: [] }];
    const r = { mission: b.mission(9), reason: 'The Command Post fell.', time: 300, stats: { antsKilled: 120, unitsTrained: 20, unitsLost: 9, buildingsBuilt: 8, buildingsLost: 2 }, left: { plastic: 340, power: 60 }, rivals: [], objectives };
    // The Million Battle, with the most that its sheets can have to say: a best time, a saved game, an ant or two.
    b.progress.updateSettings({ fullscreen: false }); // the test changes the size of the window
    b.startMillion(1);
    const { mission: yard, runtime } = b.session;
    b.saveGame('yard');
    b.leave();
    b.battles.recordVictory({ field: 'million', level: 'normal' }, 1412);
    const million = { ...r, mission: yard, reason: yard.fail[0].reason, time: 1412, stats: { ...r.stats, antsKilled: 14 }, left: { plastic: 962350.4, power: 981120 }, rivals: ['tan', 'blue', 'red'].map((army, i) => ({ army, stats: r.stats, out: i < 2 ? { time: 512 + i * 300, by: i ? 'red' : 'player' } : null })) };
    const menu = (action) => () => { b.screens.showMainMenu(); document.querySelector(`[data-action="${action}"]`).click(); };
    window.__menus = {
      'main menu': () => b.screens.showMainMenu(),
      'mission select': menu('mission-select'), 'mission select, ants': () => { menu('mission-select')(); document.querySelector('[data-campaign="ants"]').click(); b.progress.choose('tan'); }, battle: menu('battle'), 'load game': menu('load-game'), settings: menu('settings'), 'campaign complete': menu('campaign-complete'), 'campaign complete, ants': () => b.screens.showCampaignComplete('ants'),
      'how to play': menu('how-to-play'),
      ...Object.fromEntries(['controls', 'kit', 'ants'].map((t) => [`how to play, ${t}`, () => { menu('how-to-play')(); document.querySelector(`[data-tab="${t}"]`).click(); }])),
      'two players': () => b.screens.showLobby({ step: 'open', games: [{ id: 1, name: 'Somebody', setup: b.battles.last }], addresses: ['http://192.168.0.10:4173'], note: '' }),
      'two players, waiting': () => b.screens.showLobby({ step: 'waiting', setup: b.battles.last, addresses: ['http://192.168.0.10:4173'] }),
      ...Object.fromEntries([1, 9, 20, 25, 31, 36, 42].map((m) => [`briefing ${m}`, () => b.screens.showBriefing(b.mission(m))])),
      pause: () => b.screens.showPause(b.mission(9), objectives),
      victory: () => b.screens.showResult({ ...r, outcome: 'victory', medals: 2, unlocked: 10, newBest: true }),
      defeat: () => b.screens.showResult({ ...r, outcome: 'defeat', medals: 0, unlocked: null, newBest: false }),
      'Million Battle, briefing': menu('million'),
      'Million Battle, pause': () => b.screens.showPause(yard, runtime.objectives),
      'Million Battle, won': () => b.screens.showResult({ ...million, outcome: 'victory', medals: 0, unlocked: null, newBest: true }),
      'Million Battle, lost': () => b.screens.showResult({ ...million, outcome: 'defeat', medals: 0, unlocked: null, newBest: false }),
      notice: () => b.screens.showNotice('Connection lost', 'The battle cannot go on: the connection to the server broke off.'),
    };
  });
  const names = await page.evaluate(() => Object.keys(window.__menus));
  for (const [w, height] of SCREENS) {
    await page.setViewportSize({ width: w, height });
    const bad = [];
    for (const n of names) {
      const out = await page.evaluate(async (n) => { window.__menus[n](); await new Promise((r) => setTimeout(r, 40)); }, n).then(() => page.evaluate(auditMenu));
      bad.push(...out.map((o) => `${n}: ${o}`));
      if (out.length) await game.shot(`touch-menu-${w}x${height}-${n.replace(/\W+/g, '-')}`);
    }
    ok(`Menus at ${w}x${height}: ${names.length} screens fit`, !bad.length, bad.slice(0, 5).join('; '));
  }
  // The sheet scrolls under a finger.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__menus['how to play, kit']());
  await h.finger.drag([{ x: 200, y: 600 }, { x: 200, y: 250 }], { steps: 14 }); await page.waitForTimeout(200);
  ok('A long sheet scrolls with a finger', (await page.evaluate(() => document.querySelector('.sheet').scrollTop)) > 150);
  ok('Part 4: no page errors', !game.problems.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

async function part5() {
  const game = await open({ width: 844, height: 390, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  await game.screen('main-menu');
  await page.evaluate(() => { window.__bf.progress.choose('ants'); window.__bf.screens.showMainMenu(); });
  await h.press('[data-action="new-campaign"]'); await game.screen('briefing');
  await h.press('[data-action="start-mission"]');
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  ok('A mission fills the screen of a phone that allows it', await page.evaluate(() => !document.fullscreenEnabled || !!document.fullscreenElement));

  // Turning the phone
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await h.frames(5);
  const tile = async () => { const a = await h.at(20, 34), b = await h.at(21, 34); return b.x - a.x; };
  await h.look(20, 34);
  const wide = await tile();
  const troops = await h.units('trooper');
  await h.tap(troops[0].x, troops[0].y);
  await page.setViewportSize({ width: 390, height: 844 }); await h.frames(35);
  ok('Upright, the HUD stacks', await page.evaluate(() => document.querySelector('.hud').classList.contains('tall')));
  ok('Soldiers keep their size and stay selected', Math.abs((await tile()) / wide - 1) < 0.25 && (await h.selected()).length === 1, `${wide.toFixed(0)} -> ${(await tile()).toFixed(0)} px per tile`);
  await page.setViewportSize({ width: 844, height: 390 }); await h.frames(35);
  ok('And back again', await page.evaluate(() => !document.querySelector('.hud').classList.contains('tall') && document.querySelector('.hud').classList.contains('compact')));

  // Back button
  await page.evaluate(() => history.back());
  await game.screen('pause');
  ok('The Back button pauses instead of leaving', await page.evaluate(() => !!window.__bf.session));
  await h.press('[data-action="resume"]');

  // Leaving the page for another app
  await h.speed(8);
  await page.waitForFunction(() => window.__bf.session.state.time > 25, null, { timeout: 40000 });
  await h.speed(1);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok('Switching to another app pauses and saves', await page.evaluate(() => window.__bf.paused && window.__bf.saves.list().some((s) => s.auto)));
  ok('Part 5: no page errors on the phone', !game.problems.length, game.problems.slice(0, 2).join(' | '));
  await game.close();

  // Sound: allowed only after a gesture, and a finger has to be lifted for that.
  const { chromium } = require('playwright');
  const path = require('node:path');
  const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=user-gesture-required'] });
  const context = await browser.newContext({ ...PHONE, viewport: { width: 844, height: 390 }, offline: true });
  const quiet = await context.newPage();
  await quiet.addInitScript(() => { const A = window.AudioContext; window.__audio = []; window.AudioContext = class extends A { constructor(o) { super(o); window.__audio.push(this); } }; });
  await quiet.goto('file://' + (process.env.BF_PAGE || path.join(__dirname, '../../release/index.html')) + '?debug');
  await quiet.waitForSelector('[data-screen="main-menu"]');
  const f = await hand(quiet);
  await f.on('[data-action="settings"]');
  await quiet.waitForTimeout(400);
  ok('The first tap switches the sound on', await quiet.evaluate(() => window.__audio.some((a) => a.state === 'running')));
  await browser.close();

  // A laptop with a touch screen
  const both = await open({ width: 1280, height: 720, phone: { hasTouch: true } });
  // The emulator calls every touch screen the main pointer; on a laptop that is the trackpad.
  await both.page.addInitScript(() => { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer: *coarse/.test(q) ? m('not all') : m(q)); });
  await both.page.reload();
  const k = await helpers(both);
  const touched = () => both.page.evaluate(() => document.documentElement.classList.contains('touch'));
  await both.screen('main-menu');
  await both.page.evaluate(() => { window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false }); window.__bf.startMission(1); });
  await both.page.waitForSelector('[data-hud="minimap"]'); await k.frames(5);
  const mouseFirst = !(await touched());
  await k.finger.drag([{ x: 700, y: 300 }, { x: 600, y: 300 }]); await k.frames(5);
  const fingers = (await touched()) && (await both.page.isVisible('.h-tools')) && /finger|fingers/.test(await k.tip());
  await both.page.mouse.move(700, 320); await both.page.mouse.down(); await both.page.mouse.up(); await k.frames(5);
  const back = !(await touched()) && !(await both.page.isVisible('.h-tools'));
  ok('With mouse and touch screen, the HUD follows the hand in use', mouseFirst && fingers && back, `${mouseFirst} ${fingers} ${back}`);
  ok('Part 5: no page errors on the laptop', !both.problems.length, both.problems.slice(0, 2).join(' | '));
  await both.close();
}

// The first mission against the Tan army, with fingers.
async function part6() {
  const game = await open({ width: 844, height: 390, phone: PHONE });
  const { page } = game;
  const h = await helpers(game);
  await game.screen('main-menu');
  await h.press('[data-action="new-campaign"]'); await game.screen('briefing');
  const sheet = await page.textContent('[data-screen="briefing"]');
  ok('A new player starts against the Tan army', /The Tan Front, mission 1 of 12/.test(sheet) && !/click/i.test(await page.textContent('.advice')));
  await h.press('[data-action="start-mission"]');
  await page.waitForSelector('[data-hud="minimap"]'); await h.frames(6);
  const troops = await h.units('trooper');
  await h.look(21, 37);
  await h.finger.drag(await h.box(troops), { rest: 650 }); await h.frames(3);
  ok('A finger draws a box around the squad', (await h.selected()).length === 6, `${(await h.selected()).length} selected`);
  await h.look(30, 37);
  await h.tap(34, 38);
  await h.until('A tap sends the squad to the gap', done('look'), 60);
  await h.look(56, 24);
  await h.tap(62, 19);
  await h.until('It meets the Tan army', (s) => [...s.state.units.values()].some((u) => u.faction === 'tan' && u.hp < u.maxHp), 90);
  ok('Part 6: no page errors, no network requests', !game.problems.length && !game.requests.length, game.problems.slice(0, 2).join(' | '));
  await game.close();
}

(async () => {
  const parts = { 1: part1, 2: part2, 3: part3, 4: part4, 5: part5, 6: part6 };
  const wanted = process.argv[2] ? [process.argv[2]] : Object.keys(parts);
  for (const p of wanted) await parts[p]();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} of ${results.length} touch checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
