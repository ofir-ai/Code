// A battle between two browsers through the server that comes with the game.
// Usage: node tests/browser/versus.cjs   (needs a built release/, or BF_URL)
const { spawn } = require('node:child_process');
const path = require('node:path');
const { open, check, ROOT } = require('./harness.cjs');

(async () => {
  const results = [];
  const ok = (name, pass, detail) => check(results, name, pass, detail);
  let server = null;
  let url = process.env.BF_URL;
  if (!url) {
    server = spawn(process.execPath, [path.join(ROOT, 'serve.mjs'), '4198', '--no-open'], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((started, failed) => {
      server.stdout.once('data', started);
      server.once('exit', () => failed(new Error('The server did not start')));
    });
    url = 'http://localhost:4198/?debug';
  }
  const visitors = await Promise.all([open({ url, width: 1024, height: 640 }), open({ url, width: 1024, height: 640 })]);
  const [a, b] = visitors;
  await Promise.all(visitors.map(async (g, i) => {
    await g.page.waitForFunction(() => window.__bf);
    await g.page.evaluate(() => {
      const bf = window.__bf;
      bf.hideBackdrop();
      bf.showBackdrop = () => {};
      bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
    });
    await g.screen('main-menu');
    await g.action('two-players');
    await g.page.waitForSelector('[data-action="host-battle"]');
    await g.page.fill('[data-field-name="name"]', i ? 'Ben' : 'Ada');
  }));

  // --- Meeting -------------------------------------------------------------
  ok('Nobody is waiting at first', (await a.page.locator('[data-action="join-battle"]').count()) === 0);
  await a.shot('versus-1-lobby');
  await a.page.click('[data-field="playroom"]');
  await a.page.click('[data-choice="stock-rich"]');
  await a.action('host-battle');
  await a.page.waitForSelector('[data-action="withdraw"]');
  await a.shot('versus-2-waiting');
  await b.page.waitForSelector('[data-action="join-battle"]');
  const offer = await b.page.textContent('.open-games li');
  ok('The other player sees the open battle', offer.includes('Ada') && offer.includes('Playroom'), offer.replace(/\s+/g, ' '));
  await b.shot('versus-3-offer');
  await a.action('withdraw');
  await b.page.waitForSelector('[data-action="join-battle"]', { state: 'detached' });
  ok('A withdrawn battle disappears', true);
  await a.action('host-battle');
  // Both draw their first pictures now; keep a record of both worlds to compare.
  await Promise.all(visitors.map((g) => g.page.evaluate(() => {
    window.__seen = {};
    const bf = window.__bf;
    const wait = () => {
      if (!bf.match) return void setTimeout(wait, 0);
      const { lock } = bf.match, tick = lock.tick.bind(lock), flip = bf.play.seat === 'tan';
      lock.tick = () => {
        const events = tick();
        const { state } = bf.session;
        if (state.tick % 50 === 0) window.__seen[state.tick] = [...state.units.values()].map((u) => [u.id, u.type, flip ? { player: 'tan', tan: 'player' }[u.faction] ?? u.faction : u.faction, u.x, u.y, u.hp].join()).join(';');
        return events;
      };
    };
    wait();
  })));
  await b.page.click('[data-action="join-battle"]');
  await Promise.all(visitors.map((g) => g.page.waitForSelector('[data-hud="minimap"]')));

  // --- Fighting ------------------------------------------------------------
  const side = (g) => g.page.evaluate(() => {
    const { state } = window.__bf.session;
    const hq = [...state.buildings.values()].find((b) => b.faction === 'player');
    return { x: hq.x, y: hq.y, foe: window.__bf.play.foe, mine: [...state.units.values()].filter((u) => u.faction === 'player').length };
  });
  const [sa, sb] = await Promise.all(visitors.map(side));
  ok('Each player is green in an own corner', sa.x < sb.x && sa.y > sb.y && sa.mine === sb.mine, JSON.stringify([sa, sb]));
  ok('They know each other by name', sa.foe === 'Ben' && sb.foe === 'Ada');
  const orders = (g, type) => g.page.evaluate((type) => {
    const s = window.__bf.session, { state } = s;
    const mine = [...state.units.values()].filter((u) => u.faction === 'player');
    const hq = [...state.buildings.values()].find((b) => b.faction === 'player');
    const z = [...state.zones.values()][1];
    const spot = [];
    for (let d = 4; d < 12 && !spot.length; d++) for (const [dx, dy] of [[d, 0], [-d - 2, 0], [0, d], [0, -d - 2]]) if (s.sim.checkPlacement(type, hq.tx + dx, hq.ty + dy).ok) spot.push([hq.tx + dx, hq.ty + dy]);
    return [
      s.issue({ type: 'attackMove', units: mine.filter((u) => u.type !== 'worker').map((u) => u.id), x: z.x, y: z.y }).ok,
      s.issue({ type: 'train', building: hq.id, unit: 'worker' }).ok,
      s.issue({ type: 'build', units: mine.filter((u) => u.type === 'worker').slice(0, 3).map((u) => u.id), building: type, tx: spot[0][0], ty: spot[0][1] }).ok,
    ];
  }, type);
  const given = await Promise.all([orders(a, 'barracks'), orders(b, 'depot')]);
  ok('Both can give orders', given.flat().every(Boolean), JSON.stringify(given));
  const tick = (g) => g.page.evaluate(() => window.__bf.session?.state.tick ?? -1);
  await a.page.keyboard.press('Escape');
  await a.screen('pause');
  ok('The menu says that the battle goes on', (await a.page.textContent('[data-screen="pause"]')).includes('goes on'));
  const before = await tick(a);
  await a.page.waitForTimeout(4000);
  const [ta, tb] = await Promise.all(visitors.map(tick));
  ok('The clock runs on behind the menu', ta > before + 20, `${before} -> ${ta}`);
  ok('Neither runs ahead', Math.abs(ta - tb) < 30, `${ta} and ${tb}`);
  await a.shot('versus-4-menu');
  await a.action('resume');
  await a.page.waitForFunction(() => window.__bf.session.state.tick > 400, null, { timeout: 60000 });
  await Promise.all(visitors.map((g, i) => g.shot(`versus-5-battle-${i}`)));
  const [wa, wb] = await Promise.all(visitors.map((g) => g.page.evaluate(() => window.__seen)));
  const common = Object.keys(wa).filter((t) => wb[t]);
  ok('Both worlds are the same', common.length >= 7 && common.every((t) => wa[t] === wb[t]), `${common.length} moments compared`);
  const built = await Promise.all(visitors.map((g) => g.page.evaluate(() => [...window.__bf.session.state.buildings.values()].map((x) => `${x.faction}:${x.type}`).sort().join(' '))));
  ok('Each sees what the other builds', built[0].includes('player:barracks') && built[0].includes('tan:depot') && built[1].includes('tan:barracks') && built[1].includes('player:depot'), built[0]);

  // --- Leaving -------------------------------------------------------------
  await b.page.keyboard.press('Escape');
  await b.screen('pause');
  await b.action('quit-menu');
  await b.screen('main-menu');
  await a.screen('victory', 30000);
  const text = await a.page.textContent('[data-screen="victory"]');
  ok('Whoever stays has won', text.includes('Ben has left') && text.includes('against Ben'));
  await a.shot('versus-6-won');
  await a.action('two-players');
  await a.page.waitForSelector('[data-action="host-battle"]');
  ok('Another battle can follow', true);
  if (server) {
    server.kill();
    await a.page.waitForSelector('[data-action="retry-lobby"]', { timeout: 15000 });
    ok('A server that is gone is reported', true);
  }
  for (const [i, g] of visitors.entries()) {
    const problems = g.problems.filter((p) => !(server && p.includes('WebSocket')));
    ok(`No errors in browser ${i + 1}`, problems.length === 0, problems.slice(0, 3).join(' | '));
    ok(`Browser ${i + 1} asked only the own server`, g.requests.every((r) => r.startsWith('http://localhost:') || r.startsWith('ws://localhost:')));
  }
  await Promise.all(visitors.map((g) => g.close()));
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad} of ${results.length} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
