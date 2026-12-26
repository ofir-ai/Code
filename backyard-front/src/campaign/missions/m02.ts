import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew } from './kit';

/**
 * Patio corner under a row of giant flowerpots. The pots form an arc around
 * the base; the gaps between them are the only ways in.
 */
export const mission02: MissionDef = {
  id: 2,
  title: 'Beneath the Flowerpot',
  focus: 'Base building',
  briefing: {
    situation:
      'We moved up to the patio and set up camp in the shade of the big flowerpots. It is a fine spot: solid walls, spilled soil, a broken truck next door. The ants think so too.',
    orders: [
      'Build a Barracks.',
      'Train six Troopers.',
      'Defend the Command Post against two waves.',
    ],
    advice: [
      'The pots cannot be moved, chewed or climbed. Defend the gaps, not the wall.',
      'Set a rally point: select the Barracks and right-click where recruits should gather.',
    ],
  },
  debrief:
    'Two waves came, two waves went. Private Flash lost an arm, found it again and was glued back on duty by lunchtime.',
  map: {
    width: 74,
    height: 66,
    seed: 22,
    base: 'patio',
    backdrop: 'patio',
    patches: [
      { surface: 'dirt', shape: 'circle', x: 20, y: 46, r: 14, rough: 2 },
      { surface: 'dirt', shape: 'circle', x: 37, y: 34, r: 5.5, rough: 1.5 },
      { surface: 'moss', shape: 'path', points: [at(2, 14), at(20, 13), at(38, 16), at(54, 13), at(72, 15)], width: 2.6 },
      { surface: 'moss', shape: 'path', points: [at(56, 64), at(55, 46), at(57, 30), at(54, 14), at(55, 1)], width: 2.6 },
      { surface: 'lawn', shape: 'rect', x: 62, y: 0, w: 12, h: 30, rough: 2 },
      { surface: 'lawn', shape: 'circle', x: 66, y: 60, r: 8, rough: 1.5 },
    ],
    hills: [
      { x: 20, y: 46, r: 15, height: 0.5, plateau: 0.6 },
      { x: 67, y: 9, r: 9, height: 1.1 },
    ],
    hoses: [],
    props: [
      // The arc of pots: gaps north-west (4), north (6) and east (8).
      prop('flowerpot', 8, 29, { scale: 1.6, variant: 0 }),
      prop('flowerpot', 22, 25, { scale: 1.5, variant: 1 }),
      prop('flowerpot', 37, 29.5, { scale: 1.4, variant: 2 }),
      prop('flowerpot', 44, 45.5, { scale: 1.6, variant: 0 }),
      prop('flowerpotTipped', 41.5, 60, { rot: 1.35, scale: 1.4 }),
      prop('flowerpotSmall', 6, 38, { variant: 1 }),
      prop('flowerpotSmall', 52, 24, { variant: 2 }),
      prop('trowel', 28, 58, { rot: -0.25 }),
      prop('brick', 50, 38, { rot: 0.4 }),
      prop('brick', 30, 15, { rot: -0.15 }),
      ...props('pebble', [[33, 41], [47, 56], [16, 17], [60, 40], [44, 20]]),
      ...props('acorn', [[31, 24], [50, 51], [64, 34]]),
      prop('mushroom', 69, 24),
      ...strew(['leaf', 'petal', 'twig'], 21, 3, 3, 56, 60, 34),
      ...strew(['clover', 'grassTuft', 'daisy'], 22, 62, 2, 11, 28, 16),
    ],
  },
  rules: { buildings: ['depot', 'barracks'], units: ['worker', 'trooper'], unitCap: 30, lighting: 'noon' },
  start: {
    plastic: 200,
    power: 0,
    camera: at(20, 42),
    units: [
      { unit: 'worker', x: 21, y: 47, count: 2 },
      { unit: 'trooper', x: 23, y: 38, count: 4, tag: 'squad' },
    ],
    buildings: [
      { building: 'hq', tx: 13, ty: 42 },
      { building: 'burrow', tx: 66, ty: 6, tag: 'lawn-burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 24.5, y: 47.5, amount: 1500 },
      { node: 'toyRobot', x: 13, y: 53, amount: 900 },
      { node: 'toyCastle', x: 57, y: 53, amount: 1500 },
      { node: 'crumbs', x: 56, y: 17, amount: 240 },
      { node: 'crumbs', x: 47, y: 9, amount: 160 },
    ],
  },
  zones: [
    { id: 'east-gap', label: 'East gap', x: 41, y: 37.5, radius: 4 },
    { id: 'north-gap', label: 'North gap', x: 29.5, y: 27, radius: 3.5 },
  ],
  ants: {
    foragersPerNest: 2,
    waves: [
      { id: 'first', label: 'First wave', at: 170, warning: 25, from: at(70, 34), units: { antSoldier: 5 }, via: [at(52, 34)], target: 'hq' },
      { id: 'second', label: 'Second wave, north', at: 330, warning: 30, major: true, from: at(34, 3), units: { antSoldier: 6, antSpitter: 2 }, via: [at(30, 20)], target: 'hq' },
      { id: 'second-east', label: 'Second wave, east', at: 345, warning: 30, from: at(70, 34), units: { antSoldier: 4 }, via: [at(52, 34)], target: 'hq' },
    ],
  },
  objectives: [
    { id: 'barracks', kind: 'build', building: 'barracks', count: 1, text: 'Build a Barracks', hint: 'Select a Hauler, press B, then B again. Anywhere inside the ring of pots will do.' },
    { id: 'train', kind: 'train', unit: 'trooper', count: 6, text: 'Train six Troopers', after: ['barracks'], hint: 'Select the Barracks and press Q. Orders can be queued.' },
    { id: 'waves', kind: 'defeatWaves', waves: ['first', 'second', 'second-east'], text: 'Beat back the ant waves', hint: 'First the east gap, then both gaps at nearly the same time.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The Command Post fell. The flowerpots are now under new, six-legged management.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Nice shade, bad neighbours. I want a Barracks up before they come to say hello.' }] },
    { id: 'barracks-up', when: { kind: 'objective', id: 'barracks', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Barracks is standing. Mostly level, too. Queue up some Troopers and send them to the gaps.' }] },
    {
      id: 'warn-first', when: { kind: 'time', at: 146 },
      do: [
        { kind: 'message', speaker: 'scout', text: 'Five Biters on the moss, coming for the east gap. Stand together and let them come to you.', tone: 'warning' },
        { kind: 'ping', x: 45, y: 37, tone: 'warning' },
      ],
    },
    {
      id: 'first-done', when: { kind: 'waveDefeated', wave: 'first' },
      do: [
        { kind: 'grant', plastic: 80 },
        { kind: 'message', speaker: 'field', text: 'Lieutenant Mold here. That was the polite visit. They left some plastic behind, use it.', tone: 'success' },
      ],
    },
    {
      id: 'warn-second', when: { kind: 'time', at: 301 },
      do: [
        { kind: 'message', speaker: 'scout', text: 'Big one. North gap first, then the east gap a moment later. And I see Spitters, so stay near the pots.', tone: 'warning' },
        { kind: 'ping', x: 30, y: 24, tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'build', text: 'Select a Hauler and press B for the build menu, then B again for the Barracks.', keys: ['B', 'B'], until: { kind: 'uiEvent', event: 'placementStarted' } },
    { id: 'train', text: 'Select the Barracks and press Q to train a Trooper. Press it a few times to fill the queue.', keys: ['Q'], when: { kind: 'objective', id: 'barracks' }, until: { kind: 'uiEvent', event: 'trainOrdered' } },
    { id: 'rally', text: 'With the Barracks selected, right-click between the pots. New Troopers will walk there on their own.', keys: ['Right Click'], when: { kind: 'objective', id: 'barracks', delay: 6 }, until: { kind: 'uiEvent', event: 'rallySet' } },
    { id: 'workers', text: 'Two Haulers are not many. Train a few more at the Command Post while it is quiet.', keys: ['Q'], when: { kind: 'time', at: 60 }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'alert', text: 'Press Space to jump to the last alert, and Home to return to the Command Post.', keys: ['Space', 'Home'], when: { kind: 'time', at: 150 }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 450,
};
