import { afterEach, describe, expect, it } from 'vitest';
import { FIELDS } from '../../src/campaign/battles';
import { millionBattle } from '../../src/campaign/battles/million';
import { MISSIONS } from '../../src/campaign/missions';
import { createProgressStore } from '../../src/campaign/progress';
import * as content from '../../src/screens/content';
import { BUILDING_DEFS, NODE_DEFS, SUPPORT_DEFS, UNIT_DEFS, UPGRADE_DEFS } from '../../src/shared/catalog';
import { setTouch } from '../../src/shared/device';
import { TOUCH_TEXT, say } from '../../src/shared/touch-text';
import { readFileSync } from 'node:fs';

/** Words that make no sense to somebody without a mouse and a keyboard. */
const DESKTOP = /[Cc]lick|\b[Pp]ress\b(?! the button)|\b[Kk]eys\b|\b[Ss]hift\b|\bCtrl\b|\bTab\b|\bSpace\b|\bHome\b|\bwheel\b|\bmouse\b|\bcursor\b|\bEsc\b|\([A-Z][,)]|\b(with|then|and|or) [B-HJ-Z]\b|two computers/;

function texts(v: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof v === 'string') {
    if (/\s/.test(v)) out.add(v);
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'keys') texts(x, out); // fingers see no keycaps
  return out;
}

const shown = [
  ...texts([...MISSIONS, millionBattle].map((m) => ({ ...m, map: null }))),
  ...texts(FIELDS.map((f) => f.text)),
  ...texts([content.BASICS, content.TAN_GUIDE, content.FIELD_GUIDE, content.DIFFICULTIES, content.COMMANDERS]),
  ...texts([UNIT_DEFS, BUILDING_DEFS, UPGRADE_DEFS, SUPPORT_DEFS, NODE_DEFS]),
  ...MISSIONS.map((m) => content.defeatTips(m, { buildingsLost: 0, unitsLost: 9, unitsTrained: 9, time: 400 })),
  ...[[400, 9, 9], [900, 9, 9], [900, 190, 200], [900, 9, 200]].map(([time, unitsLost, unitsTrained]) => content.millionTips({ time, unitsLost, unitsTrained }, millionBattle.rules.unitCap)),
];

afterEach(() => setTouch(false));

describe('wording for fingers', () => {
  it('leaves every sentence alone while a mouse is in use', () => {
    for (const t of shown) expect(say(t)).toBe(t);
  });

  it('never mentions a key or a click on a touch screen', () => {
    setTouch(true);
    const left = [...new Set(shown.map(say))].filter((t) => DESKTOP.test(t));
    expect(left).toEqual([]);
  });

  it('has no wording for a sentence that is gone', () => {
    const files = ['present/input/card.ts', 'present/input/actions.ts', 'present/hud/hud.ts', 'present/hud/selection-panel.ts', 'screens/content.ts'].map((f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8')).join('\n');
    const known = new Set(shown);
    expect(Object.keys(TOUCH_TEXT).filter((t) => !known.has(t) && !files.includes(t))).toEqual([]);
  });

  it('names only buttons that exist', () => {
    const hud = readFileSync(new URL('../../src/present/hud/hud.ts', import.meta.url), 'utf8');
    for (const b of ['Army', 'Box', 'Add', 'Group', 'Rally']) expect(hud).toContain(`'${b}'`);
    for (const t of Object.values(TOUCH_TEXT)) for (const [, name] of t.matchAll(/\btap (Army|Box|Add|Group|Rally|Move|Build|Patrol|Place|Hold ground|Attack-move|Flare Kite|Sticker pad)\b/gi)) expect(name[0]).toBe(name[0].toUpperCase());
  });
});

describe('settings on a phone', () => {
  const store = (text: string | null) => ({ getItem: () => text, setItem: () => {}, removeItem: () => {} });

  it('start with fast graphics, and only for somebody new', () => {
    expect(createProgressStore(store(null), { quality: 'low' }).data.settings.quality).toBe('low');
    const kept = createProgressStore(store(null));
    kept.updateSettings({ quality: 'high' });
    expect(createProgressStore(store(JSON.stringify(kept.data)), { quality: 'low' }).data.settings.quality).toBe('high');
  });

  it('keep the choice about the full screen', () => {
    const s = createProgressStore(store(null));
    expect(s.data.settings.fullscreen).toBe(true);
    s.updateSettings({ fullscreen: false });
    expect(createProgressStore(store(JSON.stringify(s.data))).data.settings.fullscreen).toBe(false);
  });
});
