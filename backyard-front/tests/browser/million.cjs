// The Million Battle in a real browser: one stage, three rival armies, a million
// plastic and a million power. OFFLINE.
// Usage: node tests/browser/million.cjs [play|ends|save]   (needs a built release/)
// Without a part, all three run at the same time.
const { spawn } = require('node:child_process');
const { open, check } = require('./harness.cjs');

const part = process.argv[2];
if (!part) {
  let bad = 0;
  const parts = ['play', 'ends', 'save'];
  let running = parts.length;
  for (const p of parts)
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', (code) => {
      bad += code ? 1 : 0;
      if (!--running) process.exit(bad ? 1 : 0);
    });
}

if (part) (async () => {
  const results = [];
  const ok = (name, pass, detail) => check(results, name, pass, detail);
  const g = await open();
  const { page, action, screen, shot } = g;
  const until = (t) =>
    page.evaluate((t) => new Promise((done) => {
      const bf = window.__bf;
      bf.speed = 40;
      const look = () => (!bf.session || bf.session.state.time >= t ? ((bf.speed = 1), done()) : requestAnimationFrame(look));
      look();
    }), t);
  const frames = (n = 4) => page.evaluate((k) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  const bare = () =>
    page.evaluate(() => {
      const bf = window.__bf;
      bf.hideBackdrop();
      bf.showBackdrop = () => {};
      bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    });
  /** The last Command Post of an army falls; `by` fired the last shot. */
  const fell = (army, by) =>
    page.evaluate(([army, by]) => {
      const s = window.__bf.session, w = s.sim.world;
      for (const b of [...s.state.buildings.values()]) {
        if (b.type !== 'hq' || b.faction !== army) continue;
        const real = w.buildings.get(b.id);
        real.attacker = by ? [...s.state.units.values()].find((u) => u.faction === by).id : 0;
        w.killBuilding(real);
      }
    }, [army, by]);
  const facts = () =>
    page.evaluate(() => {
      const { state, mission, difficulty } = window.__bf.session;
      const count = (list, f) => [...list.values()].filter((e) => e.faction === f).length;
      return {
        mode: mission.mode, difficulty, time: state.time, plastic: state.economy.plastic, power: state.economy.power,
        rivals: state.rivals.map((r) => ({ id: r.id, out: r.out, units: count(state.units, r.id), buildings: count(state.buildings, r.id) })),
      };
    });
  const text = (selector) => page.textContent(selector);
  const seen = (selector) => page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.textContent), selector);

  await page.waitForFunction(() => window.__bf);
  await bare();
  await screen('main-menu');
  await { play, ends, save }[part]();

  ok('No errors', g.problems.length === 0, g.problems.slice(0, 3).join(' | '));
  ok('No network requests', g.requests.length === 0, g.requests.slice(0, 3).join(' '));
  await g.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\nmillion ${part}: ${results.length - bad} of ${results.length} passed`);
  process.exit(bad ? 1 : 0);

  async function play() {
    // --- From the menu to the briefing ---------------------------------------
    ok('The main menu offers it', (await text('[data-action="million"]')).startsWith('Million Battle'));
    ok('The whole menu fits on the screen', await page.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollHeight <= s.clientHeight + 1; }));
    await action('million');
    await screen('briefing');
    await page.waitForTimeout(500); // the sheet unfolds
    const sheet = await text('[data-screen="briefing"]');
    ok('The briefing promises a million of each', sheet.includes('1,000,000 plastic') && sheet.includes('1,000,000 power'));
    ok('And names the three armies', ['Tan army', 'Blue army', 'Red army'].every((a) => sheet.includes(a)) && /Not won on this level yet/.test(sheet));
    const posts = await page.evaluate(() => {
      const c = document.querySelector('canvas.plan'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const near = (r, g, b) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < 12) n++; return n; };
      return { tan: near(0xb9, 0x97, 0x5c), blue: near(0x3f, 0x7f, 0xd6), red: near(0xcc, 0x33, 0x40), ours: near(0x3b, 0x4f, 0x23) };
    });
    ok('The map shows four Command Posts in four colours', Object.values(posts).every((n) => n > 8), JSON.stringify(posts));
    await shot('million-1-briefing');
    await page.keyboard.press('Escape');
    await screen('main-menu');
    await action('million');
    await screen('briefing');
    await action('start-million');
    await page.waitForSelector('[data-hud="minimap"]');

    // --- The purse -----------------------------------------------------------
    await until(1);
    const start = await facts();
    ok('One million plastic and one million power', start.plastic === 1e6 && start.power === 1e6 && start.mode === 'million');
    ok('Three rival armies with a base each', start.rivals.map((r) => r.id).join() === 'tan,blue,red' && start.rivals.every((r) => r.units > 15 && r.buildings > 12), JSON.stringify(start.rivals.map((r) => [r.id, r.units, r.buildings])));
    ok('Both numbers can be read on the screen', ((await text('.hud-top')).match(/1,000,000/g) ?? []).length === 2, (await text('.hud-top')).slice(0, 60));
    await shot('million-2-start');
    const at = (x, y) => page.evaluate(([a, b]) => window.__bf.view.worldToScreen(a, b), [x, y]);
    const ours = (type) => page.evaluate((t) => { const b = [...window.__bf.session.state.buildings.values()].find((b) => b.type === t && b.faction === 'player'); return b && { x: b.x, y: b.y, queue: b.queue.length }; }, type);
    const hq = await ours('hq');
    await page.evaluate((p) => window.__bf.view.lookAt(p.x, p.y), hq);
    await frames();
    const spot = await at(hq.x, hq.y);
    await page.mouse.click(spot.x, spot.y);
    await page.waitForSelector('[data-cmd="train:worker"]');
    for (let i = 0; i < 5; i++) await page.keyboard.press('q');
    await page.waitForFunction(() => /999,750/.test(document.querySelector('.hud-top').textContent), null, { timeout: 20000 }).catch(() => {});
    ok('Five Haulers in the queue, paid from it', (await ours('hq')).queue === 5 && (await facts()).plastic === 1e6 - 250 && /999,750/.test(await text('.hud-top')), (await text('.hud-top')).slice(0, 30));
    const site = await page.evaluate((p) => {
      const s = window.__bf.session;
      for (let r = 5; r < 14; r++) for (let a = 0; a < 16; a++) { const tx = Math.round(p.x + Math.cos(a) * r), ty = Math.round(p.y + Math.sin(a) * r); if (s.sim.checkPlacement('barracks', tx, ty).ok) return { tx, ty }; }
      return null;
    }, hq);
    await page.evaluate(() => { const b = window.__bf; b.view.actions.select([...b.session.state.units.values()].filter((u) => u.faction === 'player' && u.type === 'worker').map((u) => u.id)); });
    await page.click('[data-cmd="build"]');
    await page.click('[data-cmd="build:barracks"]');
    await page.evaluate((p) => window.__bf.view.lookAt(p.tx, p.ty), site);
    await frames();
    const down = await at(site.tx + 1.5, site.ty + 1.5);
    await page.mouse.move(down.x, down.y);
    await frames();
    await page.mouse.click(down.x, down.y);
    await until((await facts()).time + 14);
    ok('Ten Haulers finish a Barracks in no time', await page.evaluate(() => [...window.__bf.session.state.buildings.values()].some((b) => b.type === 'barracks' && b.faction === 'player' && b.complete)));

    // --- The three of them ---------------------------------------------------
    const faces = [];
    for (const [t, name] of [[24, 'Colonel Umber'], [44, 'Brigadier Cobalt'], [64, 'Major Madder']]) {
      await until(t);
      await frames();
      faces.push(await page.evaluate((n) => [...document.querySelectorAll('.h-msg')].find((m) => m.querySelector('b').textContent === n)?.querySelector('img')?.src ?? null, name));
    }
    ok('Each leader introduces himself with his own picture', faces.every(Boolean) && new Set(faces).size === 3);
    await page.evaluate(() => { const { sim } = window.__bf.session; sim.script.reveal(62, 54, 200, 1e6); });
    await until(66);
    await frames(8);
    const dots = await page.evaluate(() => {
      const c = document.querySelector('canvas[data-hud="minimap"]');
      const { width: w } = c, d = c.getContext('2d').getImageData(0, 0, w, w).data;
      // Each quarter of the map belongs to one army.
      const near = (r, g, b, right, bottom) => { let n = 0; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (x > w / 2 === right && y > w / 2 === bottom && Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < 40) n++; } return n; };
      return { tan: near(0xff, 0xa0, 0x4a, false, false), blue: near(0x4d, 0xb4, 0xff, true, true), red: near(0xff, 0x4f, 0x8b, true, false), ours: near(0xc4, 0xf2, 0x7a, false, true) };
    });
    ok('Every army has its own colour on the minimap', Object.values(dots).every((n) => n > 12), JSON.stringify(dots));
    const blue = await page.evaluate(() => { const b = [...window.__bf.session.state.buildings.values()].find((b) => b.type === 'hq' && b.faction === 'blue'); window.__bf.view.lookAt(b.x, b.y); return { x: b.x, y: b.y }; });
    await frames();
    const theirs = await at(blue.x, blue.y);
    await page.mouse.click(theirs.x, theirs.y);
    await frames();
    ok('A click on their Command Post says whose it is', /Command Post/.test(await text('.h-pick')) && /Blue army\./.test(await text('.h-pick')));
    await shot('million-3-blue');
  }

  async function ends() {
    // --- One out -------------------------------------------------------------
    await page.evaluate(() => window.__bf.startMillion(21));
    await page.waitForSelector('[data-hud="minimap"]');
    await until(62);
    await page.evaluate(() => { window.__bf.session.state.economy.plastic -= 37649.6; });
    await fell('blue', 'red');
    await page.waitForSelector('.h-alert', { timeout: 20000 });
    await frames();
    ok('A knock-out is announced, with the name of the winner', (await seen('.h-alert')).some((t) => t.includes('Blue army knocked out by Red')), (await seen('.h-alert')).join(' | '));
    await shot('million-4-out');
    await until((await facts()).time + 9);
    const after = await facts();
    ok('Its whole base falls apart and its soldiers leave', after.rivals[1].units === 0 && after.rivals[1].buildings === 0 && after.rivals[1].out.by === 'red' && !after.rivals[0].out && !after.rivals[2].out);
    ok('One order of three is done', await page.evaluate(() => window.__bf.session.runtime.objectives.map((o) => `${o.id} ${o.status}`).join() === 'tan active,blue complete,red active'));

    // --- Winning -------------------------------------------------------------
    await fell('tan', 'player');
    await until((await facts()).time + 1);
    await fell('red', 'player');
    await screen('victory', 60000);
    const won = await text('[data-screen="victory"]');
    ok('With all three out, the battle is won', won.startsWith('Battle won') && /counted twice/.test(won));
    ok('The sheet says how each of them went', /Blue armyOut at \d+:\d\d, by Red/.test(won) && (won.match(/, by you/g) ?? []).length === 2 && /Plastic left962,350/.test(won) && /Power left1,000,000/.test(won), won.slice(won.indexOf('Tan army'), won.indexOf('New best')));
    ok('The best time is kept', /New best time/.test(won) && (await page.evaluate(() => window.__bf.battles.best('million', 'normal'))) > 60);
    await shot('million-5-won');

    // --- And losing ----------------------------------------------------------
    const seed = await page.evaluate(() => window.__bf.session?.seed ?? null);
    await action('replay');
    await until(3);
    const again = await facts();
    ok('Fight again hands out a new million', again.plastic === 1e6 && again.time < 10 && again.rivals.every((r) => !r.out) && (await page.evaluate(() => window.__bf.session.seed)) !== seed);
    await fell('player', 'tan');
    await screen('defeat', 60000);
    const lost = await text('[data-screen="defeat"]');
    ok('Without a Command Post the million is gone', lost.startsWith('Battle lost') && /So is the million/.test(lost) && (lost.match(/Still standing/g) ?? []).length === 3 && /Next time/.test(lost));
    await shot('million-6-lost');
    await action('quit-menu');
    await screen('main-menu');
    await action('million');
    await screen('briefing');
    ok('The briefing remembers the best win', /Your best win on this level: \d+:\d\d/.test(await text('[data-screen="briefing"]')));
    ok('The campaigns are untouched', await page.evaluate(() => { const { data } = window.__bf.progress; return data.unlocked === 1 && !Object.keys(data.missions).length; }));
  }

  async function save() {
    // --- It follows the difficulty in the settings ---------------------------
    await page.evaluate(() => window.__bf.progress.updateSettings({ difficulty: 'hard' }));
    await action('million');
    await screen('briefing');
    ok('The briefing names the difficulty', /Difficulty: Hard\./.test(await text('[data-screen="briefing"]')));
    await action('start-million');
    await page.waitForSelector('[data-hud="minimap"]');
    ok('And the battle is fought on it', (await facts()).difficulty === 'hard');
    await page.evaluate(() => {
      const bf = window.__bf, s = bf.session, mine = [...s.state.units.values()].filter((u) => u.faction === 'player');
      const men = mine.filter((u) => u.type === 'trooper').map((u) => u.id);
      s.issue({ type: 'attackMove', units: men, x: 30, y: 74 });
      bf.view.selection.set(men);
      bf.view.selection.assign(2);
    });
    await until(140);

    // --- Pause and save ------------------------------------------------------
    await page.keyboard.press('Escape');
    if (!(await page.isVisible('[data-screen="pause"]'))) await page.keyboard.press('Escape');
    await screen('pause');
    const pause = await text('[data-screen="pause"]');
    ok('The pause sheet lists three orders', ['Tan', 'Blue', 'Red'].every((a) => pause.includes(`Knock out the ${a} army`)) && pause.includes('Restart battle') && !/battle setup|mission select/.test(pause));
    await action('save-game');
    await screen('games');
    await action('save-new');
    await screen('notice');
    const saved = await page.evaluate(() => { const { state } = window.__bf.session; return { t: state.time, plastic: state.economy.plastic, units: [...state.units.values()].map((u) => [u.id, u.faction, u.x, u.y, u.hp]), lost: state.rivals.map((r) => r.stats.unitsLost) }; });
    ok('The three have been at each other already', saved.lost.reduce((a, b) => a + b, 0) > 0, `lost ${saved.lost.join(', ')}`);
    await action('ok');
    await screen('pause');
    await action('quit-menu');
    await screen('main-menu');

    // --- Load, after the page was closed -------------------------------------
    await page.reload();
    await page.waitForFunction(() => window.__bf);
    await bare();
    await screen('main-menu');
    await action('load-game');
    await screen('games');
    const list = await text('[data-screen="games"]');
    ok('The save goes by its name', (list.match(/Million Battle/g) ?? []).length === 2, list.slice(0, 120));
    await shot('million-7-load');
    await page.locator('[data-game]').nth(1).locator('[data-action="load"]').click();
    await page.waitForFunction(() => window.__bf.session, null, { timeout: 90000 });
    await page.evaluate(() => window.__bf.setPaused(true));
    const back = await page.evaluate(() => { const { state } = window.__bf.session; return { t: state.time, plastic: state.economy.plastic, units: [...state.units.values()].map((u) => [u.id, u.faction, u.x, u.y, u.hp]), group: window.__bf.view.snapshot().groups[2].length }; });
    ok('It goes on where it was saved, with every soldier of all four armies', back.t - saved.t < 0.6 && back.t >= saved.t && Math.abs(back.units.length - saved.units.length) < 4 && back.units.length > 80, `${saved.t.toFixed(1)} s, ${saved.units.length} units -> ${back.t.toFixed(1)} s, ${back.units.length} units`);
    ok('With the same money, and with its groups', Math.abs(back.plastic - saved.plastic) < 1 && back.group > 0, `${saved.plastic} -> ${back.plastic}`);

    // --- Restart, and a way back after a defeat ------------------------------
    await screen('pause');
    await action('restart');
    await until(2);
    ok('Restart begins from the first second, on the same difficulty', (await facts()).time < 9 && (await facts()).difficulty === 'hard' && (await facts()).plastic === 1e6);
    await fell('player', null);
    await screen('defeat', 60000);
    await action('load-game');
    await screen('games');
    ok('After a defeat an earlier save can be loaded', (await page.locator('[data-game]').count()) >= 1);
    await action('back');
    await screen('defeat');
    await action('quit-menu');
    await screen('main-menu');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
