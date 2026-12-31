import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew, wall } from './kit';

/** The mower's way from the shed corner down to the lower garden. */
const ROUTE = [at(31, 62), at(48, 61), at(62, 54), at(74, 45), at(88, 40), at(100, 30), at(108, 17)];

/**
 * The lower garden. The base and the broken mower are in the south-west, the
 * Heartcap in the far north-east corner. Three machine parts lie in between,
 * each kept in its own way.
 */
export const mission20: MissionDef = {
  id: 20,
  title: 'The Last Light',
  focus: 'Finale',
  briefing: {
    situation:
      'This is where it comes from. The Heartcap stands in the lower garden, its roots run under everything, and no weapon we own gets through the skin. But there is one thing in this garden that is big enough. It is red, it is out of fuel, and it has not been started since Saturday.',
    orders: [
      'Fetch the three missing parts for the mower: the spark plug, the starter cord and the fuel can.',
      'Drive the mower across the garden and over the Heartcap.',
      'Keep the Command Post standing until then.',
    ],
    advice: [
      'The spark plug lies among sleeping ants. The cord hangs next to a Spore Cap. The fuel can is under guard. Take the right people to each.',
      'The mower only rolls while soldiers walk beside it, and it stops when too many ants climb into the works. It never touches our own side.',
      'Its headlight is the brightest lamp we have. Whatever falls in front of it stays down.',
      'Sunrise is at the end of the route. We only have to last that long.',
    ],
  },
  debrief:
    'The sun came up over a very straight lane, all the way across the lower garden. The mist was gone by breakfast. The ants went home, in rows, carrying their eggs, and one of them stopped at the sandbox and put down a crumb. Colonel Resin saluted. Nobody has knocked since.',
  map: {
    width: 122,
    height: 90,
    seed: 120,
    base: 'lawn',
    backdrop: 'garden',
    patches: [
      { surface: 'patio', shape: 'rect', x: 0, y: 66, w: 36, h: 24, rough: 0 },
      { surface: 'dirt', shape: 'path', points: ROUTE, width: 9, rough: 1.4 },
      { surface: 'mulch', shape: 'circle', x: 24, y: 22, r: 11, rough: 2.2 },
      { surface: 'moss', shape: 'circle', x: 64, y: 16, r: 10, rough: 2.4 },
      { surface: 'dirt', shape: 'circle', x: 96, y: 72, r: 11, rough: 2.2 },
      { surface: 'moss', shape: 'circle', x: 109, y: 14, r: 13, rough: 2 },
      { surface: 'tallgrass', shape: 'circle', x: 42, y: 36, r: 7, rough: 2.2 },
      { surface: 'tallgrass', shape: 'circle', x: 70, y: 70, r: 7, rough: 2.2 },
      { surface: 'tallgrass', shape: 'circle', x: 88, y: 20, r: 5, rough: 1.8 },
      { surface: 'mud', shape: 'circle', x: 50, y: 78, r: 6, rough: 1.8 },
      { surface: 'mud', shape: 'circle', x: 114, y: 48, r: 6, rough: 1.8 },
    ],
    hills: [
      { x: 24, y: 20, r: 13, height: 0.9 },
      { x: 114, y: 78, r: 10, height: 1.3 },
      { x: 48, y: 10, r: 9, height: 1 },
    ],
    hoses: [{ points: [at(122, 60), at(112, 60), at(106, 55), at(110, 48), at(122, 45)], color: 'yellow' }],
    props: [
      prop('lantern', 38, 70),
      prop('lantern', 57, 63),
      prop('lantern', 84, 48),
      prop('planterBox', 4, 62, { w: 8, h: 3 }),
      ...wall('fence', 40, 85, 40, 77, 1, 8),
      prop('stump', 38, 20),
      prop('stump', 78, 30, { rot: 1 }),
      prop('flowerpot', 8, 40, { variant: 0 }),
      prop('flowerpotTipped', 83, 80, { rot: -0.4 }),
      prop('gnome', 52, 44, { variant: 1 }),
      prop('wateringCan', 104, 60, { rot: 0.4 }),
      prop('bucket', 74, 12, { variant: 2 }),
      prop('boot', 14, 50, { rot: 0.5 }),
      prop('rake', 60, 84, { rot: 0.1 }),
      ...wall('log', 50, 24, 56, 30, 1.6, 8),
      ...wall('log', 88, 62, 96, 60, 1.6, 8),
      ...props('rock', [[16, 32], [34, 30], [30, 12], [56, 10], [72, 24], [92, 52], [80, 60], [106, 80], [118, 28], [94, 14], [66, 36]]),
      ...props('pinecone', [[12, 20], [46, 50], [62, 72], [100, 46]]),
      ...props('mushroom', [[58, 20], [70, 10], [99, 8], [118, 10], [117, 22], [98, 20]]),
      ...props('glowcap', [[60, 9], [68, 20], [100, 13], [103, 7], [115, 7], [118, 16], [114, 23]], 1.3),
      ...strew(['leaf', 'twig', 'clover', 'grassTuft', 'daisy'], 201, 2, 2, 118, 86, 170),
    ],
  },
  rules: {
    buildings: ['hq', 'depot', 'barracks', 'power', 'workshop', 'barricade', 'gunnest', 'zapper', 'lightpost', 'tower', 'bunker'],
    units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'sprayer', 'tank', 'scrapHauler', 'dozer', 'halftrack', 'buggy', 'helicopter', 'stickerLayer', 'popbot', 'mortar'],
    upgrades: ['annex', 'mast', 'locker', 'gearworks', 'arcCoil', 'skyZapper'],
    support: ['airmail', 'flare'],
    unitCap: 70,
    lighting: 'night',
    visionScale: 0.7,
    eerie: true,
  },
  start: {
    plastic: 700,
    power: 150,
    camera: at(20, 70),
    units: [
      { unit: 'worker', x: 14, y: 79, count: 8 },
      { unit: 'dozer', x: 24, y: 79 },
      { unit: 'scrapHauler', x: 10, y: 80 },
      { unit: 'trooper', x: 21, y: 65, count: 8 },
      { unit: 'sprayer', x: 25, y: 66, count: 3 },
      { unit: 'medic', x: 17, y: 66, count: 2 },
      { unit: 'tank', x: 14, y: 65 },
      // The spark plug: nobody here is awake.
      { unit: 'antSoldier', x: 19, y: 17, count: 6, asleep: true, tag: 'bed' },
      { unit: 'antSoldier', x: 29, y: 17.6, count: 6, asleep: true, tag: 'bed' },
      { unit: 'antSpitter', x: 24, y: 28.6, count: 4, asleep: true, tag: 'bed' },
      { unit: 'antMajor', x: 17, y: 26, asleep: true, tag: 'bed' },
      { unit: 'antMajor', x: 31.4, y: 25.4, asleep: true, tag: 'bed' },
      // The cord: nobody here stays down.
      { unit: 'antHollow', x: 60, y: 24, count: 7, guard: { radius: 7 } },
      { unit: 'antHollow', x: 70, y: 22, count: 6, guard: { radius: 7 } },
      // The fuel can: nobody here gives way.
      { unit: 'antGuard', x: 89, y: 70, count: 5, guard: { radius: 4 }, facing: Math.PI },
      { unit: 'antSpitter', x: 96, y: 69, count: 6, guard: { radius: 6 } },
      { unit: 'antMajor', x: 99, y: 75, count: 4, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 94, y: 78, count: 10, guard: { radius: 7 } },
      // On the way.
      { unit: 'antHollow', x: 82, y: 38, count: 4, guard: { radius: 6 } },
      { unit: 'antHollow', x: 101, y: 24, count: 5, guard: { radius: 6 } },
    ],
    buildings: [
      { building: 'hq', tx: 16, ty: 72 },
      { building: 'barracks', tx: 8, ty: 70 },
      { building: 'power', tx: 27, ty: 72 },
      { building: 'burrow', tx: 100, ty: 67, tag: 'burrow' },
      { building: 'sporecap', tx: 66, ty: 13, tag: 'cap' },
      { building: 'sporecap', tx: 113, ty: 27, tag: 'cap-road' },
      { building: 'heartcap', tx: 106, ty: 11, tag: 'heart' },
    ],
    nodes: [
      { node: 'toyRobot', x: 10, y: 84, amount: 1300 },
      { node: 'toyTruck', x: 25, y: 85, amount: 1300 },
      { node: 'batteryPack', x: 33, y: 80, amount: 900 },
      { node: 'toyTruck', x: 8, y: 54, amount: 1200 },
      { node: 'toyRobot', x: 47, y: 70, amount: 1300 },
      { node: 'toyCastle', x: 62, y: 42, amount: 2400 },
      { node: 'batteryPack', x: 40, y: 48, amount: 700 },
    ],
  },
  zones: [
    { id: 'plug', label: 'Spark plug', x: 24, y: 21, radius: 4, capturable: true, captureTime: 6 },
    { id: 'cord', label: 'Starter cord', x: 62, y: 17.5, radius: 4, capturable: true, captureTime: 6 },
    { id: 'fuel', label: 'Fuel can', x: 96, y: 73, radius: 4.5, capturable: true, captureTime: 6 },
  ],
  hazards: [{ id: 'mower', label: 'The mower', path: ROUTE, speed: 0.55, warning: 18, width: 8, length: 8.5, escort: { radius: 11, jam: 6 } }],
  ants: {
    sprouts: { every: 30, max: 5 },
    waves: [
      { id: 'night-1', label: 'Hollow Ants in the lane', at: 150, warning: 20, from: at(76, 46), units: { antHollow: 10 }, target: 'hq' },
      { id: 'night-2', label: 'Ants in a hurry', at: 270, warning: 20, from: at(50, 6), units: { antSoldier: 20, antSpitter: 5, antMajor: 2 }, target: 'hq' },
      { id: 'night-3', label: 'Hollow Ants in the lane', at: 390, warning: 20, from: at(80, 44), units: { antHollow: 14, antWinged: 6 }, target: 'hq', repeat: { every: 150, growth: 1.15, times: 6 } },
      { id: 'works-1', label: 'Into the works', warning: 8, from: at(62, 74), units: { antHollow: 14 }, target: { hazard: 'mower' } },
      { id: 'works-2', label: 'Into the works', warning: 8, from: at(70, 28), units: { antHollow: 16, antSpitter: 4 }, target: { hazard: 'mower' } },
      { id: 'works-3', label: 'Into the works', warning: 8, major: true, from: at(106, 44), units: { antHollow: 18, antMajor: 4 }, target: { hazard: 'mower' } },
      { id: 'works-4', label: 'Everything that still walks', warning: 8, major: true, from: at(94, 10), units: { antHollow: 30 }, target: { hazard: 'mower' } },
    ],
  },
  objectives: [
    { id: 'plug', kind: 'capture', zones: ['plug'], text: 'Fetch the spark plug', hint: 'North of the base, in the mulch. Mind your step: a few quiet boots are better than many.' },
    { id: 'cord', kind: 'capture', zones: ['cord'], text: 'Fetch the starter cord', hint: 'Next to the Spore Cap in the north. Bring light, water or foam.' },
    { id: 'fuel', kind: 'capture', zones: ['fuel'], text: 'Fetch the fuel can', hint: 'In the south-east, behind Nest Guards. Go around them or lob over them.' },
    { id: 'drive', kind: 'drive', hazard: 'mower', text: 'Walk the mower across the garden and over the Heartcap', hint: 'Keep soldiers beside it and clear the ants out of the works.', after: ['plug', 'cord', 'fuel'] },
    { id: 'heart', kind: 'destroy', tag: 'heart', count: 1, text: 'Destroy the Heartcap', hint: 'Nothing you can carry will do it.', after: ['plug', 'cord', 'fuel'] },
    { id: 'cap', kind: 'destroy', tag: 'cap', count: 1, optional: true, text: 'Destroy the Spore Cap by the starter cord', hint: 'It opens only in the light.' },
  ],
  fail: [{ kind: 'noHq', reason: 'The Command Post went dark an hour before sunrise.' }],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'There she stands. No plug, no cord, no fuel. Three parts, soldiers, then we end this. All of it, before breakfast.' }, { kind: 'ping', x: 31, y: 62 }] },
    { id: 'heart', when: { kind: 'time', at: 14 }, do: [{ kind: 'reveal', x: 108, y: 13, radius: 6, seconds: 8 }, { kind: 'message', speaker: 'scout', text: 'I can see it from here. It has a pulse. Why does it have a pulse?', tone: 'warning' }] },
    { id: 'plug-ok', when: { kind: 'objective', id: 'plug', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Spark plug! Bit of moss on it. I can clean that.', tone: 'success' }, { kind: 'grant', plastic: 150 }] },
    { id: 'cord-ok', when: { kind: 'objective', id: 'cord', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'That is the cord. Do not pull it yet. Who pulled it?', tone: 'success' }, { kind: 'grant', plastic: 150 }] },
    { id: 'fuel-ok', when: { kind: 'objective', id: 'fuel', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'Half a can. Half a can is one lane. We only need one.', tone: 'success' }, { kind: 'grant', plastic: 150 }] },
    {
      id: 'start', when: { kind: 'all', of: [{ kind: 'objective', id: 'plug' }, { kind: 'objective', id: 'cord' }, { kind: 'objective', id: 'fuel', delay: 3 }] },
      do: [
        { kind: 'startHazard', hazard: 'mower' },
        { kind: 'message', speaker: 'engineer', text: 'All parts in. Everybody to the mower, both sides, stay beside her. Choke out. Pulling the cord in three, two...', tone: 'warning' },
        { kind: 'ping', x: 31, y: 62, moveCamera: true },
      ],
    },
    { id: 'w1', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.08 }, do: [{ kind: 'startWave', wave: 'works-1' }] },
    { id: 'w2', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.3 }, do: [{ kind: 'startWave', wave: 'works-2' }, { kind: 'message', speaker: 'unknown', text: 'tap. tap tap. tap. tap. tap tap.' }] },
    {
      id: 'help', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.46 },
      do: [
        { kind: 'spawnUnits', units: [
          { unit: 'antSoldier', x: 66, y: 60, count: 8, faction: 'ally', patrol: [at(80, 48), at(96, 38), at(104, 28)] },
          { unit: 'antMajor', x: 63, y: 62, count: 2, faction: 'ally', patrol: [at(80, 48), at(96, 38), at(104, 28)] },
        ] },
        { kind: 'message', speaker: 'field', text: 'Hold your fire! HOLD YOUR FIRE! Rows of ants from the south, red ones, live ones. They are not attacking. They are walking next to us.', tone: 'success' },
        { kind: 'ping', x: 66, y: 60 },
      ],
    },
    { id: 'w3', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.56 }, do: [{ kind: 'startWave', wave: 'works-3' }] },
    {
      id: 'dawn', when: { kind: 'hazardAt', hazard: 'mower', progress: 0.8 },
      do: [
        { kind: 'startWave', wave: 'works-4' },
        { kind: 'ambient', lighting: 'dawn', seconds: 40, vision: 1 },
        { kind: 'message', speaker: 'scout', text: 'Look east. LOOK EAST! The sun! They are not getting up any more!', tone: 'success' },
      ],
    },
  ],
  parTime: 840,
};
