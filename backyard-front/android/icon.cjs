// Draws the icon of the app from the game's own toy soldier and writes it to
// res/. Needed only to change the icon. Usage, with "npx vite" running:
//   node android/icon.cjs [http://localhost:5173]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const RES = path.join(__dirname, 'res/mipmap-xxxhdpi');
const URL = process.argv[2] || 'http://localhost:5173';
// 108 dp at four pixels each. Launchers show the middle 72 dp and may move the layers a little.
const FULL = 432;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: FULL, height: FULL } });
  await page.goto(URL + '/?debug');
  await page.waitForFunction(() => window.__bf);
  const soldier = await page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const { IconStudio } = await import('/src/present/hud/icons.ts');
    return new IconStudio(new THREE.WebGLRenderer(), null, 1024).get('u:trooper');
  });
  const blade = (x, lean, h, w, c) => `<path d="M${x} 440 Q${x + lean * 0.3} ${440 - h * 0.6} ${x + lean} ${440 - h} Q${x + lean * 0.3 + w} ${440 - h * 0.5} ${x + w} 440z" fill="${c}"/>`;
  const layers = {
    background: `<svg width="${FULL}" height="${FULL}" viewBox="0 0 432 432"><defs><radialGradient id="g" cx=".42" cy=".34" r=".78"><stop offset="0" stop-color="#ffd35a"/><stop offset=".5" stop-color="#f59a2a"/><stop offset="1" stop-color="#d9520f"/></radialGradient></defs>
      <rect width="432" height="432" fill="url(#g)"/>${[[40, -26, 190, 34, '#4f6b2f'], [92, 22, 236, 34, '#3b4f23'], [128, -18, 170, 30, '#668a3d'], [286, 30, 190, 32, '#668a3d'], [322, -14, 230, 34, '#3b4f23'], [360, 34, 186, 34, '#4f6b2f'], [8, 30, 150, 34, '#3b4f23'], [214, 10, 160, 30, '#4f6b2f']].map((b) => blade(...b)).join('')}</svg>`,
    foreground: `<img src="${soldier}" style="filter:brightness(.84) saturate(1.2) contrast(1.08) drop-shadow(0 6px 8px rgba(40,20,0,.45))">`,
    // For icons in the colours of the wallpaper only the outline counts.
    monochrome: `<img src="${soldier}">`,
  };
  const scale = 288 / 600;
  const css = `<style>*{margin:0}body{width:${FULL}px;height:${FULL}px;overflow:hidden;position:relative}img{position:absolute;width:1024px;transform-origin:0 0;left:${FULL / 2 - 545 * scale}px;top:${FULL / 2 - 345 * scale}px;transform:scale(${scale})}</style>`;
  for (const [name, html] of Object.entries(layers)) {
    await page.setContent(css + html);
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(RES, `ic_${name}.png`), omitBackground: name !== 'background' });
  }
  // The same picture in one piece, for the home screen of a phone that adds the web page.
  const inner = (n) => `<div style="position:absolute;inset:-72px;width:${FULL}px;height:${FULL}px"><img src="data:image/png;base64,${fs.readFileSync(path.join(RES, `ic_${n}.png`)).toString('base64')}" style="all:unset;position:absolute"></div>`;
  await page.setViewportSize({ width: 192, height: 192 });
  await page.setContent(`<style>*{margin:0}body{width:288px;height:288px;zoom:${2 / 3}}</style>${inner('background')}${inner('foreground')}`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(__dirname, 'icon.png') });
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
