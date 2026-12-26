import type { MissionDef } from '../../shared/mission';
import { anthill, at, prop, props, strew, tan, wall } from './kit';

const HILL = anthill(61, 45, [[48, 15], [56, 20]], 6);

/**
 * The bottom step of the porch. Teaches looking, moving, gathering, building
 * and training against the first few Tan soldiers. An ant trail runs across
 * the lawn; nobody has a quarrel with it.
 */
export const mission31: MissionDef = {
  id: 31,
  title: 'Half a Toy Box',
  focus: 'First orders',
  briefing: {
    situation:
      'All winter the green and the tan soldiers shared one toy box. This morning the lid was open, and the left half was empty. Colonel Umber has marched out with the trucks, the good batteries and every last tan soldier, and he calls the backyard his. What he left us is the bottom step of the porch.',
    orders: [
      'Take a look over the gap in the planters.',
      'Gather plastic, then build a Depot and a Barracks.',
      'Beat back the first Tan squad and burn down their forward Depot.',
    ],
    advice: [
      'Keep the soldiers together. Ten who arrive at once beat ten who arrive one by one, whatever the colour.',
      'More Haulers early means more of everything later.',
      'The ants on the lawn only want their crumbs. Let them carry.',
    ],
  },
  debrief:
    'The step is ours, and so is the lawn as far as the birdbath. In the ashes of the tan Depot there was a note, addressed to Colonel Resin: "You may keep the lid." The ants have already carried off the envelope.',
  map: {
    width: 80,
    height: 56,
    seed: 131,
    base: 'lawn',
    backdrop: 'patio',
    patches: [
      { surface: 'patio', shape: 'rect', x: 0, y: 25, w: 25, h: 31, rough: 0 },
      { surface: 'dirt', shape: 'path', points: [at(25, 39), at(38, 38), at(50, 30), at(62, 18), at(70, 12)], width: 4 },
      { surface: 'mulch', shape: 'rect', x: 30, y: 0, w: 22, h: 8, rough: 0.8 },
      { surface: 'moss', shape: 'circle', x: 69, y: 11, r: 9, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 46, y: 47, r: 5, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 74, y: 34, r: 5, rough: 1.8 },
      { surface: 'dirt', shape: 'circle', x: 62, y: 46, r: 6, rough: 2 },
    ],
    hills: [{ x: 69, y: 11, r: 12, height: 0.8, plateau: 0.6 }, { x: 40, y: 22, r: 7, height: 0.8 }],
    hoses: [{ points: [at(80, 27), at(72, 26), at(66, 29), at(60, 27)], color: 'green' }],
    props: [
      ...wall('planterBox', 27, 1, 27, 31, 3, 8),
      ...wall('planterBox', 27, 47, 27, 55, 3, 8),
      prop('flowerpot', 7, 18, { variant: 1 }),
      prop('wateringCan', 16, 12, { rot: 0.4 }),
      prop('flowerpotSmall', 22, 27, { variant: 2 }),
      prop('bowl', 40, 13, { variant: 1 }),
      prop('ball', 56, 38, { variant: 1 }),
      prop('stump', 50, 22),
      prop('gnome', 74, 47, { variant: 1 }),
      prop('boot', 34, 51, { rot: 0.3 }),
      ...props('rock', [[33, 31], [44, 33], [60, 10], [77, 20], [54, 52]]),
      ...props('brick', [[36, 43, 0.5], [57, 27, 1.1]]),
      ...props('pebble', [[31, 42], [47, 27], [63, 23], [66, 38], [40, 50]]),
      ...props('mushroom', [[31, 4], [36, 6], [70, 51]]),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 311, 30, 2, 48, 52, 90),
      ...strew(['leaf', 'petal', 'bottleCap'], 312, 2, 28, 22, 26, 14),
    ],
  },
  rules: { buildings: ['depot', 'barracks'], units: ['worker', 'trooper'], unitCap: 30, lighting: 'morning' },
  start: {
    plastic: 150,
    power: 0,
    camera: at(17, 38),
    units: [
      { unit: 'worker', x: 15, y: 43, count: 2 },
      { unit: 'trooper', x: 20, y: 34, count: 6, tag: 'squad' },
      tan('trooper', 63, 17, 4, 6, { facing: 2.4 }),
      ...HILL.units,
    ],
    buildings: [
      { building: 'hq', tx: 9, ty: 36 },
      { building: 'depot', tx: 67, ty: 9, faction: 'tan', tag: 'cache' },
      ...HILL.buildings,
    ],
    nodes: [
      { node: 'toyTruck', x: 20, y: 46, amount: 1500 },
      { node: 'toyRobot', x: 8, y: 47, amount: 1000 },
      { node: 'toyCastle', x: 40, y: 46, amount: 1200 },
      ...HILL.nodes,
    ],
  },
  zones: [{ id: 'gap', label: 'Gap in the planters', x: 34, y: 38, radius: 4 }],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [], foragersPerNest: 0 },
  objectives: [
    { id: 'look', kind: 'reach', zone: 'gap', unit: 'combat', count: 4, text: 'Move the squad to the gap in the planters', hint: 'Drag a box around the soldiers, then right-click the marked circle.' },
    { id: 'gather', kind: 'collect', resource: 'plastic', amount: 120, text: 'Deliver 120 plastic', hint: 'Select the Haulers and right-click the broken toy truck.' },
    { id: 'depot', kind: 'build', building: 'depot', count: 1, text: 'Build a Depot', after: ['gather'], hint: 'The closer it is to the broken truck, the shorter the walk.', markers: [at(16, 50)] },
    { id: 'barracks', kind: 'build', building: 'barracks', count: 1, text: 'Build a Barracks', after: ['depot'], hint: 'Select a Hauler, press B, then B again. Any free slab will do.' },
    { id: 'train', kind: 'train', unit: 'trooper', count: 4, text: 'Train four Troopers', after: ['barracks'], hint: 'Select the Barracks and press Q. Orders can be queued.' },
    { id: 'raid', kind: 'destroy', tag: 'raid', count: 7, text: 'Beat back the Tan squad', after: ['look', 'barracks'], hint: 'They come through the gap in the planters. Meet them there, all together.' },
    { id: 'cache', kind: 'destroy', tag: 'cache', count: 1, text: 'Burn down the Tan Depot', after: ['raid'], hint: 'On the mossy rise in the north-east. Four soldiers sit in front of it.', markers: [at(68.5, 10.5)] },
  ],
  fail: [{ kind: 'noHq', reason: 'The Command Post fell. The bottom step of the porch is now tan.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Colonel Resin here. Half the box is gone, and the half that is left is you. Get some eyes on that gap, then we build.' }] },
    {
      id: 'seen', when: { kind: 'objective', id: 'look', delay: 1 },
      do: [
        { kind: 'reveal', x: 50, y: 30, radius: 9, seconds: 30 },
        { kind: 'message', speaker: 'scout', text: 'Dash at the gap. Tan helmets on the rise, and a trail of ants across the lawn. The ants waved. The helmets did not.' },
      ],
    },
    { id: 'umber', when: { kind: 'time', at: 45 }, do: [{ kind: 'message', speaker: 'rival', text: 'This is Colonel Umber. We have slept under your boots for six winters, Resin. The garden is big enough for one of us.', tone: 'warning' }] },
    { id: 'depot-next', when: { kind: 'objective', id: 'gather', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Sprue here. My Haulers walk half the patio per load. Put a Depot by that truck and they will love you for it.' }] },
    { id: 'depot-up', when: { kind: 'objective', id: 'depot', delay: 1 }, do: [{ kind: 'grant', plastic: 80 }, { kind: 'message', speaker: 'engineer', text: 'Depot is open, and look, there was still something in the crate. Now a Barracks, and quickly.', tone: 'success' }] },
    {
      id: 'raid-comes', when: { kind: 'all', of: [{ kind: 'objective', id: 'barracks', delay: 55 }, { kind: 'objective', id: 'look', delay: 30 }] },
      do: [
        { kind: 'spawnUnits', units: [{ unit: 'trooper', x: 76, y: 8, count: 7, faction: 'tan', tag: 'raid', march: [at(62, 18), at(50, 30), at(36, 38), at(18, 39)] }] },
        { kind: 'ping', x: 50, y: 30, tone: 'warning' },
        { kind: 'message', speaker: 'scout', text: 'Seven tan Troopers on the dirt path, coming for the gap. Same rifles as ours. So bring more of them.', tone: 'warning' },
      ],
    },
    {
      id: 'raid-done', when: { kind: 'objective', id: 'raid', delay: 1 },
      do: [
        { kind: 'grant', plastic: 120 },
        { kind: 'reveal', x: 68, y: 11, radius: 7, seconds: 14 },
        { kind: 'message', speaker: 'field', text: 'Lieutenant Mold. They run like us, too. There is a Depot on that rise with our plastic in it. I say we go and knock.', tone: 'success' },
        { kind: 'ping', x: 68, y: 11 },
      ],
    },
  ],
  tips: [
    { id: 'pan', text: 'Look around: move the camera with the W A S D keys or the arrow keys.', keys: ['W', 'A', 'S', 'D'], until: { kind: 'uiEvent', event: 'cameraPanned' } },
    { id: 'zoom', text: 'Zoom in and out with the mouse wheel.', keys: ['Wheel'], until: { kind: 'uiEvent', event: 'cameraZoomed' } },
    { id: 'select', text: 'Hold the left button and drag a box around the six Troopers.', keys: ['Drag'], until: { kind: 'uiEvent', event: 'boxSelected' } },
    { id: 'move', text: 'Right-click the circle in the gap to send them there.', keys: ['Right Click'], until: { kind: 'uiEvent', event: 'moveOrdered' } },
    { id: 'gather', text: 'Now the Haulers: select both and right-click the broken toy truck.', keys: ['Left Click', 'Right Click'], until: { kind: 'uiEvent', event: 'gatherOrdered' } },
    { id: 'train', text: 'Click the Command Post and press Q to train another Hauler. More hands, more plastic.', keys: ['Left Click', 'Q'], until: { kind: 'uiEvent', event: 'trainOrdered' } },
    { id: 'build', text: 'Select a Hauler and press B to open the build menu.', keys: ['B'], when: { kind: 'objective', id: 'gather' }, until: { kind: 'uiEvent', event: 'buildMenuOpened' } },
    { id: 'place', text: 'Press E for the Depot, then left-click a free spot next to the truck.', keys: ['E', 'Left Click'], when: { kind: 'objective', id: 'gather' }, until: { kind: 'uiEvent', event: 'placementStarted' } },
    { id: 'group', text: 'Before the attack: select the Troopers and press Shift + 1. From now on, 1 selects them.', keys: ['Shift', '1'], when: { kind: 'objective', id: 'barracks' }, until: { kind: 'uiEvent', event: 'groupAssigned' } },
    { id: 'attack', text: 'Press F and left-click the ground to advance and fight anything on the way.', keys: ['F', 'Left Click'], when: { kind: 'objective', id: 'raid', delay: 2 }, until: { kind: 'seconds', seconds: 18 } },
  ],
  parTime: 400,
};
