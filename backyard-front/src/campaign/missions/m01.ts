import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/**
 * The old sandbox: a plank frame with two gaps. The base sits in the south-west
 * corner, the broken truck a short walk east, the ants come from the lawn.
 */
export const mission01: MissionDef = {
  id: 1,
  title: 'Sandbox Outpost',
  focus: 'First steps',
  briefing: {
    situation:
      'We are down in the old sandbox: six soldiers, two Haulers and one Command Post still warm from the mould. Something has been moving in the lawn beyond the planks.',
    orders: [
      'Move your squad to the lookout by the red bucket.',
      'Put the Haulers to work and deliver 120 plastic.',
      'Build a Depot next to the broken toy truck and stock up to 500 plastic.',
      'Drive off the ant raid.',
    ],
    advice: [
      'Right-click does the sensible thing: walk, gather or attack.',
      'The sandbox has two gaps in its frame, north and east. Ants use doors too.',
    ],
  },
  debrief:
    'The sandbox is ours, and the ants now know we are here. Sergeant Sprue reports that sand gets into everything. Morale is good.',
  map: {
    width: 66,
    height: 58,
    seed: 11,
    base: 'lawn',
    backdrop: 'fence',
    patches: [
      { surface: 'sand', shape: 'rect', x: 5, y: 10, w: 40, h: 40, rough: 0 },
      { surface: 'sand', shape: 'circle', x: 30, y: 8, r: 4 },
      { surface: 'sand', shape: 'circle', x: 47, y: 30, r: 4.5 },
      { surface: 'dirt', shape: 'path', points: [at(47, 30), at(54, 26), at(58, 17), at(64, 10)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(30, 8), at(38, 5), at(50, 6), at(58, 14)], width: 3 },
      { surface: 'moss', shape: 'circle', x: 57, y: 46, r: 6 },
    ],
    hills: [
      { x: 15, y: 18, r: 8, height: 1.3 },
      { x: 37, y: 43, r: 7, height: 0.9 },
      { x: 58, y: 44, r: 9, height: 1 },
    ],
    hoses: [],
    props: [
      // Plank frame with a north gap (x 27-33) and an east gap (y 26-34).
      ...wall('log', 5, 10, 27, 10, 1.2, 11),
      ...wall('log', 33, 10, 45, 10, 1.2, 12),
      ...wall('log', 45, 10, 45, 26, 1.2, 8),
      ...wall('log', 45, 34, 45, 50, 1.2, 8),
      ...wall('log', 5, 50, 45, 50, 1.2, 10),
      ...wall('log', 5, 10, 5, 50, 1.2, 10),
      prop('bucket', 37, 20, { variant: 1 }),
      prop('trowel', 13, 45, { rot: 0.5 }),
      prop('toyBlock', 40, 25, { rot: 0.2, variant: 0 }),
      prop('toyBlock', 40, 35.5, { rot: -0.3, variant: 1 }),
      prop('dice', 25, 14, { rot: 0.4 }),
      prop('toyBlock', 35, 13.5, { rot: 0.7, variant: 2 }),
      prop('marble', 22, 25),
      prop('eggshell', 10, 24),
      prop('ball', 54, 36),
      ...props('rock', [[52, 13], [61, 30]]),
      ...props('pebble', [[20, 47], [41, 46], [50, 22], [55, 9], [8, 14]]),
      ...props('mushroom', [[56, 50], [59, 48], [62, 41]]),
      ...strew(['bottleCap', 'leaf', 'twig'], 5, 7, 12, 36, 36, 12),
      ...strew(['clover', 'daisy', 'grassTuft'], 6, 47, 2, 17, 54, 34),
    ],
  },
  rules: { buildings: ['depot'], units: ['worker'], unitCap: 20, lighting: 'morning' },
  start: {
    plastic: 100,
    power: 0,
    camera: at(18, 34),
    units: [
      { unit: 'worker', x: 16.5, y: 37.5, count: 2 },
      { unit: 'trooper', x: 20, y: 30, count: 6, tag: 'squad' },
    ],
    buildings: [{ building: 'hq', tx: 11, ty: 32 }],
    nodes: [
      { node: 'toyTruck', x: 21.5, y: 37.5, amount: 1300 },
      { node: 'toyRobot', x: 24, y: 19, amount: 500 },
    ],
  },
  zones: [{ id: 'lookout', label: 'Lookout', x: 33, y: 24, radius: 4 }],
  ants: {
    waves: [
      { id: 'prowlers', label: 'Prowlers', from: at(61, 12), units: { antScout: 2 }, warning: 6, via: [at(47, 30)], target: at(33, 26) },
      { id: 'raid', label: 'Lawn raid', from: at(61, 12), units: { antSoldier: 7 }, warning: 25, major: true, via: [at(50, 29), at(40, 30)], target: 'hq' },
    ],
  },
  objectives: [
    {
      id: 'lookout', kind: 'reach', zone: 'lookout', unit: 'combat', count: 4, text: 'Move the squad to the lookout',
      hint: 'Drag a box around the soldiers, then right-click the marked circle.',
    },
    {
      id: 'gather', kind: 'collect', resource: 'plastic', amount: 120, text: 'Deliver 120 plastic',
      hint: 'Select the Haulers and right-click the broken toy truck.',
    },
    {
      id: 'depot', kind: 'build', building: 'depot', count: 1, text: 'Build a Depot', after: ['gather'],
      hint: 'The closer it is to the broken truck, the shorter the walk.', markers: [at(21.5, 41.5)],
    },
    {
      id: 'stock', kind: 'collect', resource: 'plastic', amount: 500, text: 'Deliver 500 plastic in all', after: ['depot'],
      hint: 'Train more Haulers at the Command Post. It pays for itself within a minute.',
    },
    {
      id: 'raid', kind: 'defeatWaves', waves: ['raid'], text: 'Drive off the ant raid', after: ['lookout', 'depot'],
      hint: 'They come through the east gap. Meet them together, not one by one.',
    },
  ],
  fail: [
    { kind: 'noHq', reason: 'The Command Post was chewed to pieces. Without it there is no outpost.' },
  ],
  triggers: [
    {
      id: 'hello', when: { kind: 'time', at: 2 },
      do: [{ kind: 'message', speaker: 'command', text: 'Colonel Resin here. Welcome to the sandbox. Get some eyes on that east gap, then we build.' }],
    },
    {
      id: 'at-lookout', when: { kind: 'objective', id: 'lookout', delay: 1 },
      do: [
        { kind: 'reveal', x: 47, y: 30, radius: 9, seconds: 40 },
        { kind: 'message', speaker: 'scout', text: 'Dash at the lookout. I see footprints. Six per ant, and a lot of them.' },
        { kind: 'startWave', wave: 'prowlers' },
      ],
    },
    {
      id: 'depot-next', when: { kind: 'objective', id: 'gather', delay: 1 },
      do: [{ kind: 'message', speaker: 'engineer', text: 'Sprue here. My Haulers are walking half the sandbox per load. Put a Depot by that truck and they will love you for it.' }],
    },
    {
      id: 'depot-up', when: { kind: 'objective', id: 'depot', delay: 1 },
      do: [
        { kind: 'spawnUnits', units: [{ unit: 'trooper', x: 8, y: 30, count: 2, tag: 'squad' }] },
        { kind: 'message', speaker: 'engineer', text: 'Depot is open for business. Two more Troopers just came out of the box, they are waiting behind the Command Post.', tone: 'success' },
      ],
    },
    {
      id: 'raid-comes', when: { kind: 'all', of: [{ kind: 'objective', id: 'depot', delay: 50 }, { kind: 'objective', id: 'lookout', delay: 25 }] },
      do: [
        { kind: 'startWave', wave: 'raid' },
        { kind: 'ping', x: 45, y: 30, tone: 'warning' },
        { kind: 'message', speaker: 'scout', text: 'Biters on the lawn, seven of them, heading for the east gap. You have less than half a minute.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'pan', text: 'Look around: move the camera with the W A S D keys or the arrow keys.', keys: ['W', 'A', 'S', 'D'], until: { kind: 'uiEvent', event: 'cameraPanned' } },
    { id: 'zoom', text: 'Zoom in and out with the mouse wheel.', keys: ['Wheel'], until: { kind: 'uiEvent', event: 'cameraZoomed' } },
    { id: 'select', text: 'Hold the left button and drag a box around the six Troopers.', keys: ['Drag'], until: { kind: 'uiEvent', event: 'boxSelected' } },
    { id: 'move', text: 'Right-click the lookout circle near the red bucket to send them there.', keys: ['Right Click'], until: { kind: 'uiEvent', event: 'moveOrdered' } },
    { id: 'gather', text: 'Now the Haulers: select both and right-click the broken toy truck.', keys: ['Left Click', 'Right Click'], until: { kind: 'uiEvent', event: 'gatherOrdered' } },
    { id: 'train', text: 'Click the Command Post and press Q to train another Hauler. More hands, more plastic.', keys: ['Left Click', 'Q'], until: { kind: 'uiEvent', event: 'trainOrdered' } },
    { id: 'build', text: 'Select a Hauler and press B to open the build menu.', keys: ['B'], when: { kind: 'objective', id: 'gather' }, until: { kind: 'uiEvent', event: 'buildMenuOpened' } },
    { id: 'place', text: 'Press E for the Depot, then left-click a free spot next to the truck.', keys: ['E', 'Left Click'], when: { kind: 'objective', id: 'gather' }, until: { kind: 'uiEvent', event: 'placementStarted' } },
    { id: 'group', text: 'Before the raid: select the Troopers and press Shift + 1. From now on, 1 selects them.', keys: ['Shift', '1'], when: { kind: 'objective', id: 'depot' }, until: { kind: 'uiEvent', event: 'groupAssigned' } },
    { id: 'attack', text: 'Press F and left-click the ground to advance and fight anything on the way.', keys: ['F', 'Left Click'], when: { kind: 'objective', id: 'depot', delay: 40 }, until: { kind: 'seconds', seconds: 18 } },
  ],
  parTime: 300,
};
