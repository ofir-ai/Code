import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * A half-finished castle of toy blocks. The curtain wall has two gates in the
 * north; everything the player needs is inside, everything else is outside.
 */
export const mission05: MissionDef = {
  id: 5,
  title: 'Block Fort',
  focus: 'Defence',
  briefing: {
    situation:
      'Someone built most of a castle here and was called in for dinner. We have the walls, the towers and two gateways with no gates. The colony has noticed all three.',
    orders: [
      'Build two Cap Gun Nests to cover the gates.',
      'Hold the West Gate and the East Gate against every attack.',
    ],
    advice: [
      'The attacks overlap. One squad at one gate is one gate too few.',
      'Barricades and Lookout Towers join into one wall in front of your guns. Leave a gap, or your own soldiers will be stuck as well.',
      'Lobbers shoot over the wall. The Barracks needs a Specialist Locker before it can train them.',
    ],
  },
  debrief:
    'Both gates held. Sergeant Sprue has started on a moat. The Colonel has pointed out that plastic floats, so the moat would only help the enemy keep clean. Digging continues.',
  map: {
    width: 82,
    height: 80,
    seed: 55,
    base: 'lawn',
    backdrop: 'house',
    patches: [
      { surface: 'wood', shape: 'rect', x: 12, y: 36, w: 58, h: 42, rough: 0 },
      { surface: 'patio', shape: 'rect', x: 22, y: 30, w: 9, h: 14, rough: 0 },
      { surface: 'patio', shape: 'rect', x: 51, y: 30, w: 9, h: 14, rough: 0 },
      { surface: 'dirt', shape: 'path', points: [at(8, 5), at(15, 16), at(26, 31)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(74, 5), at(66, 17), at(56, 31)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(15, 16), at(40, 12), at(66, 17)], width: 3 },
      { surface: 'tallgrass', shape: 'circle', x: 41, y: 22, r: 6, rough: 2 },
      { surface: 'moss', shape: 'circle', x: 6, y: 54, r: 5 },
      { surface: 'moss', shape: 'circle', x: 76, y: 60, r: 5 },
    ],
    hills: [
      { x: 41, y: 22, r: 9, height: 1.1 },
      { x: 9, y: 24, r: 7, height: 0.9 },
      { x: 74, y: 28, r: 7, height: 0.9 },
    ],
    hoses: [],
    props: [
      // Curtain wall; gates at x 23-30 and x 52-59.
      ...wall('blockWall', 11, 37, 23, 37, 2, 4),
      ...wall('blockWall', 30, 37, 52, 37, 2, 4),
      ...wall('blockWall', 59, 37, 71, 37, 2, 4),
      ...wall('blockWall', 12, 38, 12, 79, 2, 5),
      ...wall('blockWall', 70, 38, 70, 79, 2, 5),
      ...props('blockTower', [[22, 35], [31, 35], [51, 35], [60, 35], [12, 36], [70, 36], [41, 36]]),
      ...props('toyBlock', [[17, 30, 0.3], [36, 29.5, 0.7], [46, 28, -0.4], [65, 31, 0.2], [41, 48, 0]]),
      ...props('dice', [[33, 44, 0.3], [49, 45, 0.7], [20, 46, 0.1]]),
      prop('crayon', 62, 46, { rot: 0.4, variant: 0 }), prop('crayon', 18, 72, { rot: -0.6, variant: 2 }), prop('crayon', 40, 6, { rot: 0.1, variant: 1 }),
      prop('domino', 28, 25, { rot: 0.4 }), prop('domino', 55, 24, { rot: -0.4 }),
      prop('marble', 45, 42), prop('marble', 37, 40),
      prop('ball', 26, 6, { variant: 0 }),
      ...props('rock', [[4, 14], [78, 16], [58, 6]]),
      ...strew(['bottleCap', 'leaf'], 51, 15, 42, 52, 34, 12),
      ...strew(['clover', 'daisy', 'grassTuft'], 52, 2, 2, 78, 30, 44),
    ],
  },
  rules: { buildings: ['depot', 'barracks', 'barricade', 'gunnest', 'tower'], units: ['worker', 'trooper', 'scout', 'medic', 'lobber'], upgrades: ['locker'], unitCap: 40, lighting: 'afternoon' },
  start: {
    plastic: 460,
    power: 0,
    camera: at(41, 52),
    units: [
      { unit: 'worker', x: 39, y: 61.5, count: 4 },
      { unit: 'trooper', x: 26, y: 43, count: 4, tag: 'west' },
      { unit: 'trooper', x: 54, y: 43, count: 4, tag: 'east' },
    ],
    buildings: [
      { building: 'hq', tx: 39, ty: 56 },
      { building: 'barracks', tx: 31, ty: 52 },
    ],
    nodes: [
      { node: 'toyTruck', x: 32, y: 64.5, amount: 1500 },
      { node: 'toyRobot', x: 51, y: 63.5, amount: 1400 },
      { node: 'toyCastle', x: 41, y: 70, amount: 3000 },
      { node: 'crumbs', x: 41, y: 9, amount: 300 },
    ],
  },
  zones: [
    { id: 'west-gate', label: 'West Gate', x: 26.5, y: 38, radius: 5, capturable: true, captureTime: 12, owner: 'player' },
    { id: 'east-gate', label: 'East Gate', x: 55.5, y: 38, radius: 5, capturable: true, captureTime: 12, owner: 'player' },
  ],
  ants: {
    waves: [
      { id: 'w1', label: 'West attack', at: 110, warning: 25, from: at(8, 5), units: { antSoldier: 5 }, via: [at(16, 17), at(26, 32)], target: 'hq' },
      { id: 'e1', label: 'East attack', at: 185, warning: 25, from: at(74, 5), units: { antSoldier: 6 }, via: [at(66, 17), at(56, 32)], target: 'hq' },
      { id: 'w2', label: 'West attack', at: 265, warning: 25, from: at(8, 5), units: { antSoldier: 5, antSpitter: 2 }, via: [at(16, 17), at(26, 32)], target: 'hq' },
      { id: 'e2', label: 'East attack', at: 285, warning: 25, from: at(74, 5), units: { antSoldier: 6, antSpitter: 1 }, via: [at(66, 17), at(56, 32)], target: 'hq' },
      { id: 'w3', label: 'Crusher at the West Gate', at: 380, warning: 30, major: true, from: at(8, 5), units: { antSoldier: 5, antMajor: 1 }, via: [at(16, 17), at(26, 32)], target: 'hq' },
      { id: 'e3', label: 'East attack', at: 395, warning: 30, from: at(74, 5), units: { antSoldier: 7, antSpitter: 2 }, via: [at(66, 17), at(56, 32)], target: 'hq' },
      { id: 'w4', label: 'Final assault, west', at: 490, warning: 30, major: true, from: at(8, 5), units: { antSoldier: 8, antSpitter: 3 }, via: [at(16, 17), at(26, 32)], target: 'hq' },
      { id: 'e4', label: 'Final assault, east', at: 500, warning: 30, major: true, from: at(74, 5), units: { antSoldier: 6, antSpitter: 2, antMajor: 1 }, via: [at(66, 17), at(56, 32)], target: 'hq' },
    ],
  },
  objectives: [
    { id: 'nests', kind: 'build', building: 'gunnest', count: 2, text: 'Build two Cap Gun Nests', hint: 'One behind each gate, close enough to cover the opening.', markers: [at(26.5, 46), at(55.5, 46)] },
    { id: 'towers', kind: 'build', building: 'tower', count: 2, optional: true, text: 'Put a Lookout Tower at both gates', hint: 'Set each one in a row of Barricades: they join up, and the tower sees the whole road.', markers: [at(26.5, 35), at(55.5, 35)] },
    { id: 'hold', kind: 'defeatWaves', waves: ['w1', 'e1', 'w2', 'e2', 'w3', 'e3', 'w4', 'e4'], text: 'Hold both gates against every attack', hint: 'Attacks come down the west road and the east road, sometimes both at once.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The Command Post fell. The castle has new kings, and they have antennae.' },
    { kind: 'zoneLost', zones: ['west-gate', 'east-gate'], seconds: 40, reason: 'The ants held a gate for too long. With the wall open, the fort cannot be saved.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Finally, proper walls. Give me two Cap Gun Nests and I will give you a fort that says no.' }] },
    { id: 'line', when: { kind: 'objective', id: 'towers', delay: 1 }, do: [{ kind: 'grant', plastic: 80 }, { kind: 'message', speaker: 'scout', text: 'From up here I can count their legs before they leave home. Best seat in the house.', tone: 'success' }] },
    { id: 'first', when: { kind: 'time', at: 87 }, do: [{ kind: 'message', speaker: 'scout', text: 'West road, five Biters. This is them testing the door handle.', tone: 'warning' }] },
    { id: 'both', when: { kind: 'time', at: 243 }, do: [{ kind: 'message', speaker: 'scout', text: 'Both roads this time, twenty seconds apart. Do not let them pull you to one side.', tone: 'warning' }] },
    {
      id: 'crusher', when: { kind: 'time', at: 352 },
      do: [
        { kind: 'message', speaker: 'field', text: 'That big one is a Crusher. Rifles just annoy it. Lobbers and Cap Gun Nests, all of them, on that thing.', tone: 'warning' },
        { kind: 'ping', x: 12, y: 12, tone: 'warning' },
      ],
    },
    { id: 'lost-gate', when: { kind: 'any', of: [{ kind: 'zoneOwner', zone: 'west-gate', owner: 'ants' }, { kind: 'zoneOwner', zone: 'east-gate', owner: 'ants' }] }, do: [{ kind: 'message', speaker: 'command', text: 'They are holding one of my gates! Take it back now, before the rest of the colony moves in.', tone: 'warning' }] },
    {
      id: 'final', when: { kind: 'time', at: 462 },
      do: [
        { kind: 'grant', plastic: 100 },
        { kind: 'message', speaker: 'command', text: 'Last push, both gates, everything they have. I sent you some plastic. Spend it quickly.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'gun', text: 'Press B, then G, and place a Cap Gun Nest just inside a gate.', keys: ['B', 'G'], until: { kind: 'uiEvent', event: 'placementStarted' } },
    { id: 'wall', text: 'Barricades: press B, then R, and drag out a line. A Lookout Tower (B, then T) fits right into it.', keys: ['B', 'R', 'T'], when: { kind: 'objective', id: 'nests' }, until: { kind: 'seconds', seconds: 15 } },
    { id: 'locker', text: 'Lobbers need a Specialist Locker: select the Barracks and press U.', keys: ['U'], when: { kind: 'time', at: 130 }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'repair', text: 'Right-click a damaged building with Haulers selected to repair it.', keys: ['Right Click'], when: { kind: 'waveDefeated', wave: 'w1' }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 600,
};
