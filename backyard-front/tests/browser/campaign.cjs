// Plays one of the campaigns in the production build (1 to 25 the one against
// the ants, 31 to 42 the one against the Tan army): every mission is started
// from the real menus, won by the scripted player through ordinary commands,
// and its unlock is verified. The browser is closed and reopened on the way to
// prove that progress persists. Usage: node tests/browser/campaign.cjs [from] [to]
const { open, check, ROOT, OUT } = require('./harness.cjs');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SPEED = Number(process.env.BF_SPEED || 40);

(async () => {
  const from = Number(process.argv[2] || 1);
  const tan = from > 30;
  const FIRST = tan ? 31 : 1;
  const LAST = tan ? 42 : 25;
  const to = Number(process.argv[3] || LAST);
  const unlocked = (page) => page.evaluate((c) => window.__bf.progress.unlockedIn(c), tan ? 'tan' : 'ants');
  const results = [];
  const botFile = path.join(OUT, `bot-${from}.js`);
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    path.join(ROOT, 'tests/campaign/bots/index.ts'), '--bundle', '--format=iife', '--global-name=BFBots', `--outfile=${botFile}`, '--log-level=warning',
  ]);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-profile-'));
  let game = await open({ userDataDir: profile, width: 960, height: 540 });

  if (from > FIRST) {
    await game.page.evaluate(([first, n]) => {
      const p = window.__bf.progress;
      for (let i = first; i < n; i++) p.recordVictory(i, { time: 999, par: 1, unitsLost: 99 });
    }, [FIRST, from]);
    await game.page.reload();
  }

  for (let id = from; id <= to; id++) {
    const { page } = game;
    await game.screen('main-menu');
    await page.addScriptTag({ path: botFile });
    await game.action('mission-select');
    await game.screen('mission-select');
    await page.click(`[data-campaign="${tan ? 'tan' : 'ants'}"]`);
    const states = await page.$$eval('[data-mission]', (els) => Object.fromEntries(els.map((e) => [e.dataset.mission, e.dataset.state])));
    check(results, `M${id}: is the newest unlocked mission`, states[id] === 'available' && Object.entries(states).every(([k, s]) => (Number(k) > id ? s === 'locked' : true)));
    await page.click(`[data-mission="${id}"]`);
    await game.screen('briefing');
    await game.action('start-mission');
    await page.waitForFunction((n) => window.__bf.session?.mission.id === n, id);
    await page.waitForTimeout(400);
    await game.shot(`m${String(id).padStart(2, '0')}-start`);
    const started = Date.now();
    await page.evaluate((speed) => {
      const app = window.__bf;
      const bot = window.BFBots.createBot(app.session);
      const tick = app.session.tick.bind(app.session);
      app.session.tick = () => { bot.update(); return tick(); };
      app.speed = speed;
    }, SPEED);
    let shotTaken = false;
    let outcome = null;
    while (Date.now() - started < 12 * 60000) {
      outcome = await page.evaluate(() => ({
        screen: document.querySelector('[data-screen]')?.dataset.screen ?? null,
        time: window.__bf.session?.state.time ?? 0,
        outcome: window.__bf.session?.runtime.outcome,
        reason: window.__bf.session?.runtime.reason,
      }));
      if (outcome.screen === 'victory' || outcome.screen === 'defeat' || outcome.screen === 'campaign-complete') break;
      if (!shotTaken && outcome.time > 120) { shotTaken = true; await game.shot(`m${String(id).padStart(2, '0')}-mid`); }
      await page.waitForTimeout(500);
    }
    const won = outcome.screen === 'victory' || outcome.screen === 'campaign-complete';
    check(results, `M${id}: won in the browser`, won, `game time ${Math.round(outcome.time)}s, ${Math.round((Date.now() - started) / 1000)}s real; ${outcome.reason ?? ''}`);
    await game.shot(`m${String(id).padStart(2, '0')}-result`);
    if (!won) break;
    const data = await page.evaluate(() => JSON.parse(JSON.stringify(window.__bf.progress.data)));
    check(results, `M${id}: unlocks mission ${Math.min(LAST, id + 1)}`, (await unlocked(page)) === Math.min(LAST, id + 1) && data.missions[id].completed);
    if (id === LAST) check(results, 'Campaign is marked complete', data[tan ? 'tanComplete' : 'campaignComplete'] === true);
    if (id === LAST) {
      if (outcome.screen === 'victory') await game.action('next-mission');
      await game.screen('campaign-complete');
      await game.shot('campaign-complete');
      check(results, 'Campaign completion screen is reached', true);
    }
    // Close the browser completely, then reopen with the same profile.
    check(results, `M${id}: no page errors, no network requests`, game.problems.length === 0 && game.requests.length === 0, [...game.problems, ...game.requests].slice(0, 3).join(' | '));
    await game.close();
    game = await open({ userDataDir: profile, width: 960, height: 540 });
    const kept = await unlocked(game.page);
    check(results, `M${id}: progress survives closing the browser`, kept === Math.min(LAST, id + 1));
  }
  await game.close();
  fs.writeFileSync(path.join(OUT, `campaign-results-${from}-${to}.json`), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
