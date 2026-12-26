// Run against a single-file build with Playwright. The test reads the audio
// graph before the output device so it also works on a muted CI machine.
const assert = require('node:assert/strict');
const { open } = require('./harness.cjs');
const cues = require('../../src/audio/assets/cues.json');

(async () => {
  const game = await open();
  const { page, action } = game;
  try {
    await game.screen('main-menu');
    await page.evaluate((index) => {
      window.__bf.progress.updateSettings({ quality: 'low', edgeScroll: false });
      const start = AudioBufferSourceNode.prototype.start;
      const connect = AudioNode.prototype.connect;
      window.heard = [];
      AudioBufferSourceNode.prototype.start = function (...args) {
        const name = Object.keys(index).find(k => Math.abs(index[k][0] - args[1]) < 0.001);
        if (name) window.heard.push(name);
        return start.apply(this, args);
      };
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest === this.context.destination) {
          const analyser = this.context.createAnalyser();
          connect.call(this, analyser);
          const pcm = new Float32Array(analyser.fftSize);
          window.peak = () => {
            analyser.getFloatTimeDomainData(pcm);
            return Math.max(...pcm.map(Math.abs));
          };
        }
        return connect.call(this, dest, ...args);
      };
    }, cues);
    await action('settings');
    await page.waitForFunction(() => window.peak?.() > 0.001);
    const sound = page.getByRole('group', { name: 'Sound', exact: true });
    await sound.getByText('Off').click();
    await page.waitForFunction(() => window.peak() < 0.00001);
    await sound.getByText('On').click();
    await page.waitForFunction(() => window.peak() > 0.001);
    await page.getByLabel('Music', { exact: true }).press('ArrowLeft');
    const volume = await page.evaluate(() => window.__bf.progress.data.settings.musicVolume);
    assert.equal(volume, 0.55);
    await action('back');
    const heard = (...names) => page.waitForFunction(list => list.every(n => window.heard.includes(n)), names, { timeout: 15000 });
    await heard('click');
    await action('new-campaign');
    await action('start-mission');
    await heard('yard');
    await page.evaluate(() => {
      const { session, view, events } = window.__bf;
      const soldier = [...session.state.units.values()].find(u => u.type === 'trooper');
      const { id, x, y } = soldier;
      view.lookAt(x, y);
      const [tank] = session.sim.script.spawnUnits([{ unit: 'tank', x: x + 2, y }, { unit: 'helicopter', x, y: y + 1 }]);
      session.issue({ type: 'move', units: [tank], x: x + 7, y: y + 3 });
      const shot = { type: 'shot', source: id, faction: 'player', from: { x, y }, to: { x: x + 1, y }, target: null, travel: 0, splash: 0 };
      for (let i = 0; i < 30; i++) events.push({ ...shot, shot: 'rifle' });
      events.push({ ...shot, shot: 'cannon' }, { ...shot, shot: 'bite' });
      events.push({ type: 'underAttack', id, what: 'building', x, y });
    });
    await heard('flight', 'tracks', 'rifle', 'cannon', 'bite', 'baseAttack');
    assert.equal(await page.evaluate(() => window.heard.filter(n => n === 'rifle').length), 1);
    await page.reload();
    await game.screen('main-menu');
    assert.equal(await page.evaluate(() => window.__bf.progress.data.settings.musicVolume), volume);
    assert.deepEqual(game.problems, []);
    assert.deepEqual(game.requests, []);
    console.log('PASS  Offline music, mute, levels, cue limits, vehicles, combat, alerts and persistence');
  } finally {
    await game.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
