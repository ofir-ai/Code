import type { ConvoyDef, MineSpawn, MissionDef, TriggerDef, UnitSpawn } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/** Down the runner in the hall, from the back door to the kitchen. */
const RUNNER = [at(12, 29), at(28, 28), at(42, 32), at(58, 27), at(76, 31), at(94, 28), at(108, 29), at(117, 29)];
const convoy = (lead: number): ConvoyDef => ({ path: [at(12 - lead, 29), ...RUNNER.slice(1, -1), at(117 - lead * 0.8, 29)], escortRadius: 9, haltRadius: 9.5, column: true });

const mines = (spots: [number, number][]): MineSpawn[] => spots.map(([x, y]) => ({ x, y }));
const tan = (unit: UnitSpawn['unit'], x: number, y: number, count: number, radius = 6): UnitSpawn => ({ unit, x, y, count, faction: 'tan', guard: { radius }, facing: Math.PI });

/** Nobody waits forever in a hallway: whoever stands still gets company from the cloakroom. */
const hunters = [250, 330, 400, 470, 540, 610].map((time, i): TriggerDef => ({
  id: `hunt-${i + 1}`,
  when: { kind: 'time', at: time },
  do: [
    { kind: 'spawnUnits', units: [
      { unit: 'trooper', x: 20, y: 5, count: 3 + i * 2, faction: 'tan', march: [at(14, 20), at(14, 29), at(42, 31), at(76, 30), at(108, 29)] },
      { unit: 'rocketeer', x: 23, y: 5, count: 1 + i, faction: 'tan', march: [at(16, 20), at(14, 29), at(42, 31), at(76, 30), at(108, 29)] },
    ] },
    { kind: 'ping', x: 20, y: 6, tone: 'warning' },
    ...(i === 0 ? [{ kind: 'message' as const, speaker: 'scout' as const, text: 'Boots behind us! They are coming out of the cloakroom. We cannot stay here.', tone: 'warning' as const }] : []),
  ],
}));

/**
 * The hall. No base, three trucks and a long rug full of snap-cap mines that
 * only Sweepers and Corporal Dash can see.
 */
export const mission22: MissionDef = {
  id: 22,
  title: 'Mind Your Step',
  focus: 'Mines',
  briefing: {
    situation:
      'The Tan army came from inside the house, so inside the house we go. Three trucks with everything for a new base have to get down the hall to the kitchen. The rug looks clean. Too clean. One of our Haulers put a foot on it and was found in the lampshade.',
    orders: [
      'Clear a way through the mines on the rug.',
      'Bring at least two of the three trucks to the kitchen door.',
    ],
    advice: [
      'Sweepers and Corporal Dash spot mines that nobody else can see. Send them ahead, and keep the rest a few steps behind.',
      'A Sweeper takes a mine apart when it is close, or when you right-click it. Mines do not mind who steps on them, unless it is a Sweeper.',
      'Dash and the Longshots reach further than anything the Tan army has posted here. Let them shoot first.',
      'Trucks follow the rug, always a little behind the soldiers. They stop for the enemy and for every mine that has been found, but not for the ones that have not.',
    ],
  },
  debrief:
    'The trucks are parked under the kitchen table. The Sweepers took forty caps out of the rug and will not say what they are building with them. Sergeant Sprue says the inside of a slipper is warm, dark, and nobody else\'s business.',
  map: {
    width: 124,
    height: 58,
    seed: 122,
    base: 'wood',
    backdrop: 'lounge',
    patches: [
      { surface: 'rug', shape: 'rect', x: 18, y: 21, w: 88, h: 16, rough: 0 },
      { surface: 'tile', shape: 'rect', x: 108, y: 0, w: 16, h: 58, rough: 0 },
      { surface: 'stone', shape: 'rect', x: 0, y: 18, w: 14, h: 22, rough: 0 },
    ],
    hills: [],
    hoses: [{ points: [at(44, 58), at(46, 50), at(54, 45), at(62, 47), at(66, 56)], color: 'cable' }],
    props: [
      ...wall('cupboard', 28, 6, 52, 6, 5, 12),
      ...wall('cupboard', 80, 52, 102, 52, 5, 11),
      prop('boot', 24, 45, { rot: 0.4 }),
      prop('boot', 31, 48, { rot: 0.2 }),
      prop('slipper', 72, 50, { rot: 1.3, variant: 1 }),
      prop('slipper', 62, 11, { rot: 0.4, variant: 0 }),
      prop('ball', 40, 47, { variant: 0 }),
      prop('chairLeg', 78, 8), prop('chairLeg', 88, 8), prop('chairLeg', 78, 17), prop('chairLeg', 88, 17),
      prop('book', 36, 18, { rot: 0.3, variant: 2 }), prop('book', 50, 40, { rot: 1.0, variant: 0 }), prop('book', 90, 42, { rot: 0.2, variant: 3 }),
      prop('toyTrain', 67, 19, { rot: 0.1, variant: 1 }),
      prop('powerStrip', 55, 49, { rot: 0.1 }),
      prop('yarn', 98, 14, { variant: 1 }),
      ...wall('blockWall', 104, 8, 104, 21, 2, 5),
      ...wall('blockWall', 104, 37, 104, 50, 2, 5),
      prop('blockTower', 104, 23), prop('blockTower', 104, 35),
      ...props('toyBlock', [[46, 20, 0.3], [47, 38, 0.7], [70, 38, 0.4], [84, 23, 0.9], [96, 36, 0.2]]),
      ...props('dice', [[34, 38, 0.3], [56, 18, 0.7], [88, 38, 0.5]]),
      ...props('marble', [[62, 40], [74, 22], [38, 41], [100, 30]]),
      ...props('domino', [[58, 39, 0.3], [59.6, 39.5, 0.4], [61, 40.4, 0.6]]),
      ...strew(['dust', 'paperclip', 'dust', 'bottleCap'], 221, 2, 2, 120, 54, 70),
    ],
  },
  rules: { buildings: [], units: [], unitCap: 40, lighting: 'lounge' },
  start: {
    plastic: 0,
    power: 0,
    camera: at(14, 29),
    units: [
      { unit: 'dash', x: 17, y: 28 },
      { unit: 'sweeper', x: 16, y: 31, count: 2 },
      { unit: 'trooper', x: 12, y: 25, count: 10 },
      { unit: 'gunner', x: 10, y: 33, count: 3 },
      { unit: 'marksman', x: 8, y: 25, count: 2 },
      { unit: 'rocketeer', x: 7, y: 32, count: 2 },
      { unit: 'medic', x: 6, y: 27, count: 3 },
      { unit: 'sprue', x: 70, y: 46, stranded: true, tag: 'sergeant' },
      // First post: behind the first field.
      tan('trooper', 43, 24, 3), tan('gunner', 44, 34, 1),
      // Marksmen on both sides of the second field.
      tan('marksman', 58, 14, 1, 3), tan('marksman', 66, 42, 1, 3), tan('trooper', 62, 24, 3),
      // The slipper has a guard.
      tan('trooper', 66, 47, 2, 4), tan('gunner', 74, 44, 1, 4),
      // Mortars behind the chair.
      tan('thumper', 83, 12, 2, 3), tan('trooper', 82, 20, 3),
      // Armour on the third field.
      { unit: 'tank', x: 92, y: 33, faction: 'tan', guard: { radius: 6 }, facing: Math.PI }, tan('trooper', 95, 25, 3),
      // The kitchen door.
      tan('trooper', 111, 25, 4), tan('gunner', 111, 33, 2), tan('rocketeer', 114, 29, 2),
    ],
    buildings: [
      { building: 'gunnest', tx: 106, ty: 24, faction: 'tan', tag: 'door' },
      { building: 'gunnest', tx: 106, ty: 33, faction: 'tan', tag: 'door' },
    ],
    nodes: [],
    mines: mines([
      // First field.
      [25, 28.5], [28, 25.5], [29, 31], [31, 28], [33.5, 30], [34, 25], [27, 34], [32, 34.5], [36, 33],
      // Second field.
      [49, 30], [51, 26.5], [52.5, 31.5], [54.5, 28], [56, 24], [57, 31], [59.5, 27], [53, 35], [60, 34],
      // Third field.
      [79, 31], [81, 27.5], [82.5, 33], [85, 30], [86, 25.5], [87.5, 28], [89, 31.5], [84, 35.5],
      // Around the slipper and the chair.
      [69, 42], [73, 40], [77, 24], [80, 22],
      // On the threshold.
      [101, 28], [103, 30.5], [102, 26],
    ]),
  },
  zones: [
    { id: 'hall', label: 'Middle of the hall', x: 60, y: 28, radius: 7, visible: false },
    { id: 'door', label: 'Kitchen door', x: 117, y: 29, radius: 5 },
  ],
  tan: { plastic: 0, power: 0 },
  ants: { waves: [] },
  objectives: [
    { id: 'convoy', kind: 'escort', tag: 'convoy', count: 2, text: 'Bring two trucks to the kitchen door', hint: 'Sweepers first, then soldiers, then trucks.' },
    { id: 'door', kind: 'destroy', tag: 'door', count: 2, text: 'Clear the two Cap Gun Nests at the kitchen door', hint: 'Corkers, or Longshots and patience.' },
    { id: 'sergeant', kind: 'rescue', tag: 'sergeant', count: 1, optional: true, text: 'Find Sergeant Sprue', hint: 'Last seen going into a slipper, south of the rug.' },
  ],
  fail: [
    { kind: 'tagLost', tag: 'convoy', minAlive: 2, reason: 'Two trucks are gone. There is no base in one truck.' },
    { kind: 'noUnits', reason: 'The whole escort is gone, and the rug is still full of mines.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'scout', text: 'Dash here. I can see caps under the rug, like peas under a mattress. Sweepers to me. Everybody else: walk where we walked.' }] },
    { id: 'load', when: { kind: 'time', at: 14 }, do: [{ kind: 'message', speaker: 'field', text: 'The trucks need a minute. Use it. I want a clean lane before anything with wheels goes on that rug.' }] },
    {
      id: 'roll', when: { kind: 'time', at: 70 },
      do: [
        { kind: 'spawnUnits', units: [0, 3.5, 7].map((lead) => ({ unit: 'truck', x: 12 - lead, y: 29, faction: 'ally', tag: 'convoy', facing: 0, convoy: convoy(lead) })) },
        { kind: 'spawnUnits', units: [{ unit: 'sweeper', x: 10, y: 25, count: 2 }] },
        { kind: 'ping', x: 9, y: 29 },
        { kind: 'message', speaker: 'field', text: 'Trucks are ready, and two more Sweepers rode in the cab. The trucks follow the soldiers, so mind where you lead them.' },
      ],
    },
    { id: 'half', when: { kind: 'zoneEntered', zone: 'hall', by: 'player' }, do: [{ kind: 'message', speaker: 'rival', text: 'You are on my rug, green soldier. I laid those caps myself. Count them if you like.', tone: 'warning' }] },
    { id: 'sergeant', when: { kind: 'rescued', tag: 'sergeant' }, do: [{ kind: 'message', speaker: 'engineer', text: 'Three days in a slipper. Do not ask. Give me a rifle and point me at somebody tan.', tone: 'success' }] },
    ...hunters,
  ],
  tips: [
    { id: 'sweep', text: 'Select the two Sweepers and right-click a mine you can see, or simply walk them ahead: they clear what they find.', keys: ['Right Click'], when: { kind: 'time', at: 6 }, until: { kind: 'seconds', seconds: 24 } },
    { id: 'groups', text: 'Give the Sweepers their own group, so that they never walk into a fight with everybody else.', keys: ['Shift', '1'], when: { kind: 'time', at: 34 }, until: { kind: 'uiEvent', event: 'groupAssigned' } },
  ],
  parTime: 480,
};
