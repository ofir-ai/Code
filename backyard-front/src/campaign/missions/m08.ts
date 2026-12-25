import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew } from './kit';

/**
 * The lawn slopes down to the south-west corner, where the base stands. When
 * the sprinkler starts, the water climbs from there; only the rockery ridge in
 * the north-east stays dry.
 */
export const mission08: MissionDef = {
  id: 8,
  title: 'Sprinkler Surge',
  focus: 'Relocation',
  briefing: {
    situation:
      'Someone turned on the sprinkler and went inside. Our base sits in the lowest corner of the lawn, and the lowest corner is about to become a pond.',
    orders: [
      'Move at least eight units to the rockery ridge in the north-east.',
      'Build a new Command Post on the ridge.',
      'Deliver 600 plastic there to get the new base going.',
      'Fit it with a Toolbox Annex and build a Snap-Lid Bunker.',
      'Beat back whoever else wants a dry place to stand.',
    ],
    advice: [
      'A Command Post costs 300 plastic. Whatever you do down here, keep that in your pocket.',
      'Standing water damages units and structures. Leave before it reaches you, not after.',
      'Dismantling a building returns half its price. The water returns nothing.',
      'A Snap-Lid Bunker fires at four ants at once in every direction, but not far. Put it where they have to pass.',
    ],
  },
  debrief:
    'New base, new view, dry boots. The old Command Post was last seen floating past the birdbath with its light still on.',
  map: {
    width: 98,
    height: 86,
    seed: 88,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      { surface: 'mud', shape: 'circle', x: 8, y: 78, r: 11, rough: 2.2 },
      { surface: 'dirt', shape: 'path', points: [at(28, 58), at(38, 48), at(50, 42), at(60, 33), at(70, 26)], width: 4 },
      { surface: 'dirt', shape: 'path', points: [at(30, 64), at(46, 66), at(62, 60), at(74, 46), at(78, 32)], width: 3.4 },
      { surface: 'stone', shape: 'circle', x: 78, y: 19, r: 12, rough: 1.8 },
      { surface: 'moss', shape: 'circle', x: 78, y: 19, r: 7, rough: 1.4 },
      { surface: 'moss', shape: 'circle', x: 44, y: 74, r: 6, rough: 1.4 },
      { surface: 'mulch', shape: 'circle', x: 24, y: 18, r: 11, rough: 1.8 },
      { surface: 'tallgrass', shape: 'circle', x: 44, y: 24, r: 6, rough: 1.8 },
    ],
    hills: [
      // The slope: a wide hollow whose deepest point is the south-west corner.
      { x: 8, y: 78, r: 48, height: -1.35, plateau: 0.1 },
      { x: 78, y: 19, r: 22, height: 2.4, plateau: 0.62 },
      { x: 50, y: 42, r: 9, height: 1.3, plateau: 0.45 },
      { x: 66, y: 57, r: 8, height: 1.2, plateau: 0.4 },
      { x: 24, y: 18, r: 14, height: 1.6, plateau: 0.5 },
    ],
    hoses: [{ points: [at(1, 40), at(10, 42), at(17, 37), at(22, 40)], color: 'blue' }],
    props: [
      prop('sprinkler', 23, 41.5),
      prop('gnome', 86, 9, { variant: 2 }),
      ...props('rock', [[67, 14], [90, 16], [88, 28], [72, 9.5], [64, 23]], 1.1),
      ...props('rock', [[52, 47], [47, 38], [69, 60], [30, 24], [18, 12]]),
      ...props('pebble', [[60, 28], [70, 32], [83, 33], [40, 56], [54, 62], [34, 50]]),
      prop('log', 58, 48, { rot: 0.9, w: 7 }),
      prop('bucket', 36, 72, { variant: 2 }),
      prop('stick', 20, 52, { rot: 0.3 }),
      ...props('mushroom', [[27, 13], [21, 24], [29, 19]]),
      prop('pinecone', 90, 48), prop('pinecone', 56, 14),
      ...strew(['clover', 'daisy', 'grassTuft', 'leaf'], 81, 2, 30, 94, 54, 64),
      ...strew(['clover', 'petal', 'grassTuft'], 82, 2, 2, 60, 28, 26),
    ],
  },
  rules: { buildings: ['hq', 'depot', 'barracks', 'barricade', 'gunnest', 'tower', 'bunker'], units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'scrapHauler', 'dozer'], upgrades: ['annex', 'locker'], unitCap: 40, lighting: 'overcast' },
  start: {
    plastic: 340,
    power: 0,
    camera: at(26, 60),
    units: [
      { unit: 'worker', x: 29, y: 64, count: 5 },
      { unit: 'trooper', x: 30, y: 57, count: 8, tag: 'squad' },
      { unit: 'medic', x: 27, y: 56.5, tag: 'squad' },
      // Ants who had the same idea about high ground.
      { unit: 'antSoldier', x: 50, y: 40, count: 3, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 76, y: 22, count: 4, guard: { radius: 8 }, tag: 'ridge-ants' },
      { unit: 'antSpitter', x: 80, y: 17, count: 2, guard: { radius: 8 }, tag: 'ridge-ants' },
    ],
    buildings: [
      { building: 'hq', tx: 22, ty: 60, tag: 'old-hq' },
      { building: 'barracks', tx: 19, ty: 53, tag: 'old-barracks' },
    ],
    nodes: [
      { node: 'toyTruck', x: 30.5, y: 68, amount: 500 },
      { node: 'toyRobot', x: 17, y: 65, amount: 400 },
      { node: 'toyCastle', x: 84, y: 20, amount: 2400 },
      { node: 'toyTruck', x: 24, y: 17, amount: 900 },
    ],
  },
  zones: [{ id: 'ridge', label: 'Rockery ridge', x: 78, y: 19, radius: 12 }],
  ants: {
    waves: [
      { id: 'wet-ants', label: 'Soaked ants', warning: 25, major: true, from: at(94, 60), units: { antSoldier: 7, antSpitter: 2 }, via: [at(82, 38)], target: at(78, 23) },
      { id: 'wet-ants-2', label: 'More soaked ants', warning: 25, major: true, from: at(56, 4), units: { antSoldier: 6, antSpitter: 2 }, via: [at(63, 14)], target: at(76, 18) },
      { id: 'wet-ants-3', label: 'The whole wet colony', warning: 30, major: true, from: at(94, 60), units: { antSoldier: 13, antSpitter: 3, antMajor: 1 }, via: [at(82, 38)], target: at(78, 23) },
    ],
  },
  objectives: [
    { id: 'move', kind: 'reach', zone: 'ridge', count: 8, text: 'Move eight units to the ridge', hint: 'Troopers first, Haulers behind them. There are ants on the ridge.' },
    { id: 'hq', kind: 'build', building: 'hq', count: 1, zone: 'ridge', text: 'Build a Command Post on the ridge', hint: 'Costs 300 plastic. Several Haulers build faster than one.' },
    { id: 'supply', kind: 'collect', resource: 'plastic', amount: 600, zone: 'ridge', text: 'Deliver 600 plastic on the ridge', after: ['hq'], hint: 'There is a collapsed toy castle on the east side of the ridge.' },
    { id: 'annex', kind: 'upgrade', upgrade: 'annex', count: 1, text: 'Fit a Toolbox Annex to the Command Post', after: ['hq'], hint: 'Select the new Command Post and press U. It opens the heavier construction plans.' },
    { id: 'bunker', kind: 'build', building: 'bunker', count: 1, zone: 'ridge', text: 'Build a Snap-Lid Bunker on the ridge', after: ['annex'], hint: 'Needs a Barracks. The southern slope is where most of them climb up.' },
    { id: 'defend', kind: 'defeatWaves', waves: ['wet-ants', 'wet-ants-2', 'wet-ants-3'], text: 'Hold the ridge against three attacks', after: ['hq'], hint: 'They climb up wherever the slope is gentle. The rocks give good cover.' },
  ],
  fail: [
    { kind: 'noHq', after: 420, reason: 'The old Command Post is under water and there is no new one. The company is now officially homeless.' },
    { kind: 'noUnits', reason: 'Everyone was lost to the flood or the ants.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'scout', text: 'See that spray? That is the big sprinkler. We are standing in what I would call the deep end.', tone: 'warning' }] },
    { id: 'orders', when: { kind: 'time', at: 12 }, do: [{ kind: 'message', speaker: 'command', text: 'We are moving house. High ground, north-east, everybody. And nobody spends the Command Post money!' }, { kind: 'reveal', x: 78, y: 19, radius: 10, seconds: 25 }, { kind: 'ping', x: 78, y: 19 }] },
    { id: 'flood-1', when: { kind: 'time', at: 60 }, do: [{ kind: 'water', level: -0.95, seconds: 60 }, { kind: 'message', speaker: 'engineer', text: 'Water in the corner by the mud. About three minutes until it reaches the Command Post.', tone: 'warning' }, { kind: 'ping', x: 10, y: 76, tone: 'warning' }] },
    { id: 'flood-2', when: { kind: 'time', at: 150 }, do: [{ kind: 'water', level: -0.6, seconds: 90 }, { kind: 'message', speaker: 'engineer', text: 'It is climbing. The robot pile goes under next, then us. Pack what you can.', tone: 'warning' }] },
    { id: 'flood-3', when: { kind: 'time', at: 260 }, do: [{ kind: 'water', level: 0.35, seconds: 170 }, { kind: 'message', speaker: 'command', text: 'The whole lawn is going under. If you are not on a hill, get on a hill. Now.', tone: 'warning' }] },
    { id: 'hq-up', when: { kind: 'objective', id: 'hq', delay: 2 }, do: [{ kind: 'message', speaker: 'engineer', text: 'New Command Post is up, and level this time. There is a castle next door. Get the Haulers on it, and then I want my toolbox.', tone: 'success' }] },
    { id: 'annex-up', when: { kind: 'objective', id: 'annex', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Toolbox Annex is bolted on. Now I can build you a Snap-Lid Bunker: thick walls, four slits, one lid. Ants hate the lid.', tone: 'success' }] },
    { id: 'wave-1', when: { kind: 'objective', id: 'hq', delay: 30 }, do: [{ kind: 'startWave', wave: 'wet-ants' }, { kind: 'message', speaker: 'scout', text: 'We are not the only ones looking for a dry spot. Wet, angry ants, coming up from the south.', tone: 'warning' }] },
    { id: 'wave-2', when: { kind: 'objective', id: 'hq', delay: 115 }, do: [{ kind: 'startWave', wave: 'wet-ants-2' }, { kind: 'message', speaker: 'scout', text: 'Second lot, from the west this time. They swam. I did not know they could do that.', tone: 'warning' }] },
    { id: 'wave-3', when: { kind: 'objective', id: 'hq', delay: 200 }, do: [{ kind: 'startWave', wave: 'wet-ants-3' }, { kind: 'message', speaker: 'command', text: 'Everything with six legs and wet feet is coming up the southern slope. This hill is taken. Tell them.', tone: 'warning' }] },
  ],
  tips: [
    { id: 'all', text: 'Press Ctrl + A to select every soldier at once, then right-click the ridge on the minimap.', keys: ['Ctrl', 'A'], when: { kind: 'time', at: 16 }, until: { kind: 'seconds', seconds: 16 } },
    { id: 'annex', text: 'Select the Command Post and press U to add the Toolbox Annex. Work goes on while it is fitted.', keys: ['U'], when: { kind: 'objective', id: 'hq' }, until: { kind: 'objective', id: 'annex' } },
    { id: 'hq', text: 'With Haulers on the ridge, press B and then H to place the new Command Post.', keys: ['B', 'H'], when: { kind: 'objective', id: 'move' }, until: { kind: 'objective', id: 'hq' } },
  ],
  parTime: 480,
};
