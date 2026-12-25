// Shared helpers for the real-browser checks. Needs Playwright with Chromium
// (globally installed or `npm i -D playwright`). Always runs OFFLINE: the
// page is opened from file:// and every network request is recorded.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.BF_OUT || path.join(ROOT, 'test-output');
fs.mkdirSync(OUT, { recursive: true });

async function open({ width = 1280, height = 720, userDataDir, url, debug = true, phone = null } = {}) {
  const file = process.env.BF_PAGE || path.join(ROOT, 'release/index.html');
  const target = url || 'file://' + file + (debug ? '?debug' : '');
  const options = { viewport: { width, height }, offline: !target.startsWith('http'), args: ['--mute-audio'] };
  let context, browser;
  if (userDataDir) context = await chromium.launchPersistentContext(userDataDir, options);
  else {
    browser = await chromium.launch({ args: options.args });
    context = await browser.newContext({ viewport: options.viewport, offline: options.offline, ...phone });
  }
  const page = context.pages()[0] || (await context.newPage());
  const problems = [];
  const requests = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + (e.stack || e.message)));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push('console: ' + m.text());
  });
  page.on('crash', () => { problems.push('page crashed'); console.log('PAGE CRASHED'); });
  page.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.push(r.url());
  });
  await page.goto(target);
  return {
    page, context, problems, requests,
    shot: (name) => page.screenshot({ path: path.join(OUT, name + '.png') }),
    action: (name) => page.click(`[data-action="${name}"]`),
    screen: (name, timeout = 15000) => page.waitForSelector(`[data-screen="${name}"]`, { state: 'visible', timeout }),
    close: async () => { await context.close(); if (browser) await browser.close(); },
  };
}

/**
 * Real fingers, sent through the browser's own input pipeline: they arrive as
 * touch and pointer events, imitated mouse events included.
 */
async function hand(page) {
  const cdp = await page.context().newCDPSession(page);
  const wait = (ms) => page.waitForTimeout(ms);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const self = {
    down: (...points) => send('touchStart', points),
    to: (...points) => send('touchMove', points),
    up: () => send('touchEnd', []),
    async tap(p) {
      // Sent together: a slow page must not stretch the tap into a hold.
      await Promise.all([send('touchStart', [p]), send('touchEnd', [])]);
      await wait(60);
    },
    async doubleTap(p) {
      await Promise.all(['touchStart', 'touchEnd', 'touchStart', 'touchEnd'].map((type) => send(type, type === 'touchStart' ? [p] : [])));
      await wait(60);
    },
    async hold(p, ms = 750) {
      await send('touchStart', [p]);
      await wait(ms);
      await send('touchEnd', []);
      await wait(60);
    },
    /** One finger, or several at once: each path is [from, to]. */
    async drag(paths, { rest = 0, steps = 8, end = 120 } = {}) {
      const list = Array.isArray(paths[0]) ? paths : [paths];
      await send('touchStart', list.map(([a]) => a));
      if (rest) await wait(rest);
      for (let i = 1; i <= steps; i++) {
        await send('touchMove', list.map(([a, b]) => mix(a, b, i / steps)));
        await wait(16);
      }
      await wait(end);
      await send('touchEnd', []);
      await wait(60);
    },
    /** Middle of an element, brought into view first. Fails unless it is really there to be touched. */
    async on(selector) {
      let p = null;
      for (let i = 0; i < 40 && !p; i++) {
        p = await page.evaluate((q) => {
          const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length);
          if (!e) return null;
          e.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = e.getBoundingClientRect();
          const at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          return e.contains(document.elementFromPoint(at.x, at.y)) ? at : null;
        }, selector);
        if (!p) await wait(100);
      }
      if (!p) throw new Error(`Nothing to touch at ${selector}`);
      return self.tap(p);
    },
  };
  return self;
}

function check(results, name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
}

module.exports = { open, hand, check, ROOT, OUT };
