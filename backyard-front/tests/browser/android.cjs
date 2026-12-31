// The Android app, as far as a computer can tell: takes the page out of
// release/backyard-front.apk and opens it the way android/ does, under the
// address of the app, with nothing else to be reached. Whether a phone installs
// it can only be seen on a phone.
// The app may be older than the page next to it: then it holds the game of its
// own version, and is judged by that.
// Usage: node tests/browser/android.cjs   (after node android/build.mjs)
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { hand, check } = require('./harness.cjs');

const ROOT = path.resolve(__dirname, '../..');
const APK = process.env.BF_APK || path.join(ROOT, 'release/backyard-front.apk');
const PAGE = 'https://appassets.androidplatform.net/index.html';
const results = [];
const ok = (name, pass, detail) => check(results, name, pass, detail);
const quiet = { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 };

(async () => {
  const facts = execFileSync('aapt', ['dump', 'badging', APK], quiet).toString();
  ok('One entry in the list of apps, with a name and an icon', /application-label:'Backyard Front'/.test(facts) && /icon='res\/mipmap-anydpi-v26\/ic_launcher\.xml'/.test(facts) && (facts.match(/launchable-activity/g) ?? []).length === 1);
  ok('Asks for no permission', !/uses-permission/.test(facts));
  ok('Runs from Android 8 on', /sdkVersion:'26'/.test(facts));
  ok('Signed', /Verifies/.test(execFileSync('apksigner', ['verify', '--verbose', APK], quiet).toString()));
  const page = execFileSync('unzip', ['-p', APK, 'assets/index.html'], quiet);
  const version = facts.match(/versionName='([^']*)'/)[1];
  const newest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const size = `${(page.length / 1e6).toFixed(1)} MB`;
  if (version === newest) ok('Holds the game of this release', page.equals(fs.readFileSync(path.join(ROOT, 'release/index.html'))), size);
  else ok(`Holds a whole game of its own version, ${version} (the page is ${newest})`, /^<!doctype html>/i.test(page.subarray(0, 40)) && /<\/html>\s*$/.test(page.subarray(-40)) && page.length > 5e6, size);

  const browser = await chromium.launch({ args: ['--mute-audio'] });
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const problems = [];
  const strays = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.split('?')[0] === PAGE) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: page });
    if (!/favicon/.test(url)) strays.push(url);
    return route.fulfill({ status: 404, body: '' });
  });
  const p = await context.newPage();
  p.on('pageerror', (e) => problems.push(String(e)));
  // An app has no full screen to ask for: it fills it already.
  await p.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  const show = (name) => p.waitForSelector(`[data-screen="${name}"]`, { state: 'visible', timeout: 20000 });
  await p.goto(PAGE + '?debug');
  await show('main-menu');
  const f = await hand(p);
  ok('The menu opens, ready for fingers', await p.evaluate(() => document.documentElement.classList.contains('touch')));
  await f.on('[data-action="two-players"]');
  await p.waitForTimeout(300);
  ok('Two players explains how instead of looking for a server', /serve\.mjs/.test(await p.textContent('.sheet')));
  await f.on('[data-action="back"]');
  await show('main-menu');
  await f.on('[data-action="new-campaign"]');
  await show('briefing');
  await f.on('[data-action="start-mission"]');
  await p.waitForSelector('[data-hud="minimap"]');
  await p.waitForTimeout(800);
  ok('A mission runs', await p.evaluate(() => window.__bf.session.state.tick > 3));
  // onBackPressed goes back as long as the page has somewhere to go.
  await p.evaluate(() => history.back());
  await show('pause');
  ok('The Back button pauses', await p.evaluate(() => !!window.__bf.session && window.__bf.paused));
  await p.evaluate(() => window.__bf.progress.recordVictory(31, { time: 200, par: 300, unitsLost: 0 }));
  await p.reload();
  await show('main-menu');
  ok('Progress is still there after the app was closed', /1 of 12/.test(await p.textContent('.sheet')));
  ok('No page errors, and nothing asked of any other address', !problems.length && !strays.length, [...problems, ...strays].slice(0, 3).join(' | '));
  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} of ${results.length} app checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
