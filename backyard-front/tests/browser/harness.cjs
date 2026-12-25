// Shared helpers for the real-browser checks. Needs Playwright with Chromium
// (globally installed or `npm i -D playwright`). Always runs OFFLINE: the
// page is opened from file:// and every network request is recorded.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.BF_OUT || path.join(ROOT, 'test-output');
fs.mkdirSync(OUT, { recursive: true });

async function open({ width = 1280, height = 720, userDataDir, url, debug = true } = {}) {
  const file = process.env.BF_PAGE || path.join(ROOT, 'release/index.html');
  const target = url || 'file://' + file + (debug ? '?debug' : '');
  const options = { viewport: { width, height }, offline: !target.startsWith('http'), args: ['--mute-audio'] };
  let context, browser;
  if (userDataDir) context = await chromium.launchPersistentContext(userDataDir, options);
  else {
    browser = await chromium.launch({ args: options.args });
    context = await browser.newContext({ viewport: options.viewport, offline: options.offline });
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

function check(results, name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
}

module.exports = { open, check, ROOT, OUT };
