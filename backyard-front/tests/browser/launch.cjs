// Final launch check for both documented ways to start the game. Run it with
// the network switched off; it also proves that outside hosts are unreachable.
const { open, check, ROOT } = require('./harness.cjs');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const results = [];
const reachable = (host, port) => new Promise((r) => {
  const s = net.connect({ host, port, timeout: 3000 }, () => { s.destroy(); r(true); });
  s.on('error', () => r(false)).on('timeout', () => { s.destroy(); r(false); });
});

async function play(name, url) {
  const game = await open({ url });
  const { page } = game;
  await game.screen('main-menu');
  await game.shot('launch-' + name.replace(/\W+/g, '-'));
  await page.evaluate(() => document.fonts.ready);
  check(results, `${name}: bundled fonts are used`, await page.evaluate(() => ['Barlow', 'Barlow Condensed', 'Saira Stencil One'].every((f) => document.fonts.check(`16px "${f}"`) && [...document.fonts].some((x) => x.family.replace(/["']/g, '') === f && x.status === 'loaded'))));
  await game.action('new-campaign'); await game.screen('briefing'); await game.action('start-mission');
  await page.waitForSelector('[data-hud="minimap"]');
  await page.waitForFunction(() => document.querySelector('[data-res="units"]') && document.querySelectorAll('#stage canvas').length > 0);
  await page.waitForTimeout(2500);
  const outside = game.requests.filter((r) => !r.startsWith('http://localhost:'));
  check(results, `${name}: menu, briefing and the first mission start`, true);
  check(results, `${name}: no errors, nothing requested from outside`, !game.problems.length && !outside.length, [...game.problems, ...outside].slice(0, 3).join(' | '));
  await game.close();
}

(async () => {
  check(results, 'The internet is unreachable during this check', !(await reachable('1.1.1.1', 443)) && !(await reachable('github.com', 443)));
  await play('double-clicked file', 'file://' + path.join(ROOT, 'release/index.html'));
  const server = spawn(process.execPath, [path.join(ROOT, 'serve.mjs'), '4199', '--no-open'], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => server.stdout.once('data', r));
  try { await play('local server', 'http://localhost:4199/'); } finally { server.kill(); }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
