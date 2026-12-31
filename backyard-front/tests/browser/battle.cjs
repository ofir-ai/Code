// Battles outside the campaign and saved games, in a real browser. OFFLINE.
// Usage: node tests/browser/battle.cjs [play|save]   (needs a built release/, or BF_URL)
// Without a part, both run at the same time.
const { spawn } = require('node:child_process');
const { open, check } = require('./harness.cjs');

const part = process.argv[2];
if (!part) {
  let bad = 0;
  let running = 2;
  for (const p of ['play', 'save'])
    spawn(process.execPath, [__filename, p], { stdio: 'inherit' }).on('exit', (code) => {
      bad += code ? 1 : 0;
      if (!--running) process.exit(bad ? 1 : 0);
    });
}

if (part) (async () => {
  const results = [];
  const ok = (name, pass, detail) => check(results, name, pass, detail);
  const g = await open({ url: process.env.BF_URL });
  const { page, action, screen, shot } = g;
  const time = () => page.evaluate(() => window.__bf.session?.state.time ?? -1);
  const until = (t) =>
    page.evaluate((t) => new Promise((done) => {
      const bf = window.__bf;
      bf.speed = 40;
      const look = () => (!bf.session || bf.session.state.time >= t ? ((bf.speed = 1), done()) : requestAnimationFrame(look));
      look();
    }), t);

  /** Menus answer at once without the 3D scene behind them; that scene has its own check. */
  const bare = () =>
    page.evaluate(() => {
      const bf = window.__bf;
      bf.hideBackdrop();
      bf.showBackdrop = () => {};
      bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    });
  const finish = (faction) => page.evaluate((f) => { const s = window.__bf.session; for (const b of [...s.state.buildings.values()]) if (b.type === 'hq' && b.faction === f) s.sim.world.killBuilding(b); }, faction);

  await page.waitForFunction(() => window.__bf);
  await bare();
  await screen('main-menu');
  if (part === 'play') await play();
  else await save();

  ok('No errors', g.problems.length === 0, g.problems.slice(0, 3).join(' | '));
  if (!process.env.BF_URL) ok('No network requests', g.requests.length === 0, g.requests.slice(0, 3).join(' '));
  await g.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${part}: ${results.length - bad} of ${results.length} passed`);
  process.exit(bad ? 1 : 0);

  async function play() {
    await action('battle');
    await screen('battle');
    ok('Battle setup lists six fields', (await page.locator('[data-field]').count()) === 6);
    await page.click('[data-field="kitchen"]');
    await page.click('[data-commander="easy"]');
    await page.click('[data-choice="stock-rich"]');
    await page.click('[data-choice="ants-few"]');
    ok('The choice is marked', (await page.getAttribute('[data-field="kitchen"]', 'aria-pressed')) === 'true' && (await page.getAttribute('[data-commander="easy"]', 'aria-pressed')) === 'true');
    const drawn = await page.evaluate(() => {
      const c = document.querySelector('canvas.plan');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 400) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
      return seen.size;
    });
    ok('The plan of the field is drawn', drawn > 6, `${drawn} colours`);
    await shot('battle-1-setup');
    await action('start-battle');
    await page.waitForSelector('[data-hud="minimap"]');
    const start = await page.evaluate(() => {
      const { state, mission } = window.__bf.session;
      const count = (f) => [...state.units.values()].filter((u) => u.faction === f).length;
      return { id: mission.id, title: mission.title, mode: mission.mode, mine: count('player'), theirs: count('tan'), plastic: state.economy.plastic, lit: mission.rules.lighting };
    });
    ok('The battle starts as chosen', start.title === 'Kitchen Floor' && start.mode === 'battle' && start.plastic === 1400, JSON.stringify(start));
    ok('Both armies are the same size', start.mine === start.theirs && start.mine > 8);
    await page.waitForTimeout(1200);
    await shot('battle-2-start');

    // --- The computer plays --------------------------------------------------
    await until(100);
    const theirs = await page.evaluate(() => {
      const s = window.__bf.session.state;
      return { buildings: [...s.buildings.values()].filter((b) => b.faction === 'tan').length, trained: s.rivals[0].stats.unitsTrained, plastic: s.economy.plasticDelivered };
    });
    ok('The Tan army builds and trains', theirs.buildings > 1 && theirs.trained > 0, JSON.stringify(theirs));

    // --- Winning and losing --------------------------------------------------
    await finish('tan');
    await screen('victory', 60000);
    ok('Destroying the Tan Command Post wins', (await page.textContent('[data-screen="victory"] h2')) === 'Battle won');
    ok('The best time is kept', (await page.evaluate(() => window.__bf.battles.best('kitchen', 'easy'))) !== null);
    await shot('battle-6-won');
    await action('replay');
    await until(5);
    await finish('player');
    await screen('defeat', 60000);
    ok('Losing the last Command Post loses', (await page.textContent('[data-screen="defeat"] h2')) === 'Battle lost');
    await shot('battle-7-lost');
    await action('battle');
    await screen('battle');
    ok('The campaign is untouched', (await page.evaluate(() => window.__bf.progress.data.unlocked)) === 1 && (await page.evaluate(() => Object.keys(window.__bf.progress.data.missions).length)) === 0);
    await action('back');
    await screen('main-menu');
  }

  async function save() {
    await page.evaluate(() => window.__bf.startBattle({ field: 'croquet', level: 'normal', stock: 'rich', ants: 'none' }, 11));
    await page.waitForSelector('[data-hud="minimap"]');
    // Give the soldiers something to do, a group and a camera position to remember.
    await page.evaluate(() => {
      const bf = window.__bf, s = bf.session, mine = [...s.state.units.values()].filter((u) => u.faction === 'player');
      const men = mine.filter((u) => u.type !== 'worker').map((u) => u.id);
      const z = [...s.state.zones.values()].sort((a, b) => Math.hypot(a.x - mine[0].x, a.y - mine[0].y) - Math.hypot(b.x - mine[0].x, b.y - mine[0].y))[0];
      s.issue({ type: 'attackMove', units: men, x: z.x, y: z.y });
      // A Hauler stays at home, so that somebody of the group is there to find again.
      men.push(mine.find((u) => u.type === 'worker').id);
      bf.view.selection.set(men);
      bf.view.selection.assign(3);
    });
    await until(100);

    // --- Saving --------------------------------------------------------------
    await page.evaluate(() => window.__bf.view.lookAt(40, 40));
    // Esc drops the selection first, if any of the soldiers is still standing.
    if (await page.evaluate(() => window.__bf.view.selectedIds.size ?? window.__bf.view.selectedIds.length)) await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await screen('pause');
    await shot('battle-3-pause');
    await action('save-game');
    await screen('games');
    await action('save-new');
    await screen('notice');
    const saved = await page.evaluate(() => {
      const { state, sim } = window.__bf.session;
      const list = window.__bf.saves.list();
      return { t: state.time, units: [...state.units.values()].map((u) => [u.id, u.x, u.y, u.hp]), saves: list.length, hash: window.__bf.saves.read(list[0].id).hash, view: window.__bf.view.snapshot(), waves: sim.state.waves.length };
    });
    ok('The game is saved', saved.saves === 1);
    await action('ok');
    await screen('pause');
    await action('resume');
    await until(saved.t + 30);
    await page.keyboard.press('Escape');
    await screen('pause');
    await action('quit-menu');
    await screen('main-menu');
    ok('Quitting saves by itself', (await page.evaluate(() => window.__bf.saves.list().filter((s) => s.auto).length)) === 1);

    // --- Loading, after the page was closed ----------------------------------
    await page.reload();
    await page.waitForFunction(() => window.__bf);
    await bare();
    await screen('main-menu');
    await action('load-game');
    await screen('games');
    ok('Both saves are listed', (await page.locator('[data-game]').count()) === 2);
    await shot('battle-4-load');
    await page.locator('[data-game]').nth(1).locator('[data-action="load"]').click();
    await page.waitForFunction(() => window.__bf.session, null, { timeout: 60000 });
    await page.evaluate(() => window.__bf.setPaused(true));
    const back = await page.evaluate(() => ({ t: window.__bf.session.state.time, view: window.__bf.view.snapshot(), units: [...window.__bf.session.state.units.values()].map((u) => [u.id, u.x, u.y, u.hp]) }));
    ok('The battle goes on where it was saved', back.t - saved.t < 0.6 && back.t >= saved.t, `${saved.t} -> ${back.t}`);
    ok('Every unit is there', back.units.length === saved.units.length && back.units.every((u, i) => u[0] === saved.units[i][0] && Math.hypot(u[1] - saved.units[i][1], u[2] - saved.units[i][2]) < 3));
    ok('Camera and groups are back', Math.hypot(back.view.x - saved.view.x, back.view.y - saved.view.y) < 1 && back.view.groups[3].length > 0 && back.view.groups[3].join() === saved.view.groups[3].join());
    await shot('battle-5-loaded');

    // --- A game saved with other rules ---------------------------------------
    await action('quit-menu');
    await page.evaluate(() => {
      const { saves } = window.__bf;
      const game = saves.read(saves.list().find((s) => !s.auto).id);
      saves.write({ ...game, id: 'old', hash: '0000000000000000' });
      window.__bf.loadGame('old');
    });
    await screen('notice', 60000);
    ok('A save that does not fit is refused', (await page.textContent('[data-screen="notice"]')).includes('another version'));
    await action('ok');
    await action('load-game');
    await screen('games');
    const row = page.locator('[data-game="old"]');
    await row.locator('[data-action="delete-game"]').click();
    await row.locator('[data-action="delete-game"]').click();
    ok('A save can be deleted', (await page.locator('[data-game]').count()) === 2);
    await action('back');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
